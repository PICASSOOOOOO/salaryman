import { eq, sql } from "drizzle-orm";
import { db, orgInvitesTable, orgMembersTable, pool } from "@workspace/db";

async function run(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("This script is development-only; production backfills require a separately approved process.");
  }
  const apply = process.argv.includes("--apply");
  const pendingMembers = await db.execute(sql`
    SELECT user_id, org_id FROM org_members
    WHERE invite_email IS NOT NULL
      AND (invite_email_index IS NULL OR invite_email NOT LIKE 'app:v2:%')
    ORDER BY org_id, user_id
  `);
  const pendingInvites = await db.execute(sql`
    SELECT id FROM org_invites
    WHERE invite_email IS NOT NULL
      AND (invite_email_index IS NULL OR invite_email NOT LIKE 'app:v2:%')
    ORDER BY id
  `);
  const memberIds = pendingMembers.rows.map((row) => {
    const record = row as { user_id: string; org_id: number };
    return { userId: record.user_id, orgId: Number(record.org_id) };
  });
  const inviteIds = pendingInvites.rows.map((row) => Number((row as { id: number }).id));
  if (!apply) {
    console.log(`Dry run: ${memberIds.length} organization-member and ${inviteIds.length} organization-invite emails need encryption.`);
    return;
  }

  const updated = await db.transaction(async (tx) => {
    const members = await tx.select({
      orgId: orgMembersTable.orgId,
      userId: orgMembersTable.userId,
      inviteEmail: orgMembersTable.inviteEmail,
    }).from(orgMembersTable)
      .where(sql`${orgMembersTable.inviteEmail} IS NOT NULL`)
      .for("update");
    const invites = await tx.select({
      id: orgInvitesTable.id,
      inviteEmail: orgInvitesTable.inviteEmail,
    }).from(orgInvitesTable)
      .where(sql`${orgInvitesTable.inviteEmail} IS NOT NULL`)
      .for("update");
    const membersByKey = new Map(members.map((row) => [`${row.orgId}:${row.userId}`, row]));
    const invitesById = new Map(invites.map((row) => [row.id, row]));

    let memberCount = 0;
    for (const { orgId, userId } of memberIds) {
      const row = membersByKey.get(`${orgId}:${userId}`);
      if (!row?.inviteEmail) continue;
      const email = row.inviteEmail.trim().toLowerCase();
      await tx.update(orgMembersTable)
        .set({ inviteEmail: email, inviteEmailIndex: email })
        .where(sql`${orgMembersTable.orgId} = ${orgId} AND ${orgMembersTable.userId} = ${userId}`);
      memberCount++;
    }

    let inviteCount = 0;
    for (const id of inviteIds) {
      const row = invitesById.get(id);
      if (!row?.inviteEmail) continue;
      const email = row.inviteEmail.trim().toLowerCase();
      await tx.update(orgInvitesTable).set({ inviteEmail: email, inviteEmailIndex: email })
        .where(eq(orgInvitesTable.id, id));
      inviteCount++;
    }
    return { members: memberCount, invites: inviteCount };
  });
  console.log(`Encrypted ${updated.members} organization-member and ${updated.invites} organization-invite email records.`);
}

run()
  .catch((error: unknown) => {
    console.error("Organization invite email backfill stopped safely; no email values were logged.", error instanceof Error ? error.name : "UnknownError");
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
