import { eq, sql } from "drizzle-orm";
import {
  accountIdentitiesTable,
  db,
  pool,
  usersTable,
} from "@workspace/db";
import { normalizeUserEmail } from "../lib/user-email-index";

type EmailRow = { id: string; email: string | null };

function assertUniqueNormalizedEmails(rows: EmailRow[], kind: string): void {
  const ownerByEmail = new Map<string, string>();
  for (const row of rows) {
    const email = normalizeUserEmail(row.email ?? "");
    if (!email) continue;
    const previousOwner = ownerByEmail.get(email);
    if (previousOwner && previousOwner !== row.id) {
      throw new Error(`Duplicate normalized ${kind} values; backfill stopped before writing.`);
    }
    ownerByEmail.set(email, row.id);
  }
}

async function backfill(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("This script is development-only; production backfills use a separately approved process.");
  }
  const apply = process.argv.includes("--apply");
  const userRows = await db.select({ id: usersTable.id, email: usersTable.email })
    .from(usersTable);
  const linkedRows = await db.select({
    id: accountIdentitiesTable.id,
    email: accountIdentitiesTable.providerEmail,
  }).from(accountIdentitiesTable);

  assertUniqueNormalizedEmails(userRows, "primary email");
  assertUniqueNormalizedEmails(linkedRows, "linked email");

  const pendingUserIds = await db.execute(sql`
    SELECT id FROM users
    WHERE email IS NOT NULL
      AND (email_index IS NULL OR email NOT LIKE 'app:v2:%')
    ORDER BY id
  `);
  const pendingIdentityIds = await db.execute(sql`
    SELECT id FROM account_identities
    WHERE provider_email IS NOT NULL
      AND (provider_email_index IS NULL OR provider_email NOT LIKE 'app:v2:%')
    ORDER BY id
  `);
  const userIds = pendingUserIds.rows.map((row) => String((row as { id: string }).id));
  const identityIds = pendingIdentityIds.rows.map((row) => String((row as { id: string }).id));

  if (!apply) {
    console.log(`Dry run: ${userIds.length} primary and ${identityIds.length} linked emails need encryption.`);
    return;
  }

  const updated = await db.transaction(async (tx) => {
    const lockEmails = [...new Set([
      ...userRows.map((row) => normalizeUserEmail(row.email ?? "")),
      ...linkedRows.map((row) => normalizeUserEmail(row.email ?? "")),
    ].filter(Boolean))].sort();
    for (const email of lockEmails) {
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${email}))`);
    }

    const lockedUsers = await tx.select({
      id: usersTable.id,
      email: usersTable.email,
    }).from(usersTable).where(sql`${usersTable.email} IS NOT NULL`).for("update");
    const lockedIdentities = await tx.select({
      id: accountIdentitiesTable.id,
      email: accountIdentitiesTable.providerEmail,
    }).from(accountIdentitiesTable).where(sql`${accountIdentitiesTable.providerEmail} IS NOT NULL`).for("update");
    const lockedEmails = new Set([
      ...lockedUsers.map((row) => normalizeUserEmail(row.email ?? "")),
      ...lockedIdentities.map((row) => normalizeUserEmail(row.email ?? "")),
    ].filter(Boolean));
    if ([...lockedEmails].some((email) => !lockEmails.includes(email))) {
      throw new Error("Account email changed during backfill; retry after sign-in activity settles.");
    }
    assertUniqueNormalizedEmails(lockedUsers, "primary email");
    assertUniqueNormalizedEmails(lockedIdentities, "linked email");

    const transactionUserIds = await tx.execute(sql`
      SELECT id FROM users
      WHERE email IS NOT NULL
        AND (email_index IS NULL OR email NOT LIKE 'app:v2:%')
      ORDER BY id
    `);
    const transactionIdentityIds = await tx.execute(sql`
      SELECT id FROM account_identities
      WHERE provider_email IS NOT NULL
        AND (provider_email_index IS NULL OR provider_email NOT LIKE 'app:v2:%')
      ORDER BY id
    `);
    const currentUserIds = transactionUserIds.rows.map((row) => String((row as { id: string }).id));
    const currentIdentityIds = transactionIdentityIds.rows.map((row) => String((row as { id: string }).id));
    const lockedUsersById = new Map(lockedUsers.map((row) => [row.id, row]));
    const lockedIdentitiesById = new Map(lockedIdentities.map((row) => [row.id, row]));

    let primaryUpdated = 0;
    let linkedUpdated = 0;
    for (const id of currentUserIds) {
      const row = lockedUsersById.get(id);
      if (!row?.email) continue;
      const email = normalizeUserEmail(row.email);
      await tx.update(usersTable).set({ email, emailIndex: email }).where(eq(usersTable.id, id));
      primaryUpdated++;
    }
    for (const id of currentIdentityIds) {
      const row = lockedIdentitiesById.get(id);
      if (!row?.email) continue;
      const email = normalizeUserEmail(row.email);
      await tx.update(accountIdentitiesTable)
        .set({ providerEmail: email, providerEmailIndex: email })
        .where(eq(accountIdentitiesTable.id, id));
      linkedUpdated++;
    }
    return { primaryUpdated, linkedUpdated };
  });

  console.log(`Encrypted ${updated.primaryUpdated} primary and ${updated.linkedUpdated} linked email records.`);
}

backfill()
  .catch((error: unknown) => {
    console.error("Email backfill stopped safely; no email values were logged.", error instanceof Error ? error.name : "UnknownError");
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
