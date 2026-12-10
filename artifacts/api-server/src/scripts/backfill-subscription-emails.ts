import { and, eq, sql } from "drizzle-orm";
import { db, featureTrialsTable, pool, subscribersTable } from "@workspace/db";

type PendingEmail = { id: number; email: string };
type TrialEmail = PendingEmail & { featureKey: string };

function normalized(email: string): string {
  return email.trim().toLowerCase();
}

function assertNoDuplicates(
  rows: Array<PendingEmail | TrialEmail>,
  kind: string,
): void {
  const keys = new Set<string>();
  for (const row of rows) {
    const key = `${normalized(row.email)}${"featureKey" in row ? `:${row.featureKey}` : ""}`;
    if (keys.has(key)) throw new Error(`Duplicate normalized ${kind} values; backfill stopped before writing.`);
    keys.add(key);
  }
}

async function run(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("This script is development-only; production backfills require a separately approved process.");
  }
  const apply = process.argv.includes("--apply");
  const subscribers = await db.select({ id: subscribersTable.id, email: subscribersTable.email })
    .from(subscribersTable);
  const trials = await db.select({
    id: featureTrialsTable.id,
    email: featureTrialsTable.email,
    featureKey: featureTrialsTable.featureKey,
  }).from(featureTrialsTable);
  assertNoDuplicates(subscribers, "subscriber email");
  assertNoDuplicates(trials, "feature-trial email");

  const pendingSubscribers = await db.execute(sql`
    SELECT id FROM subscribers
    WHERE email_index IS NULL OR email NOT LIKE 'app:v2:%'
  `);
  const pendingTrials = await db.execute(sql`
    SELECT id FROM feature_trials
    WHERE email_index IS NULL OR email NOT LIKE 'app:v2:%'
  `);
  const subscriberIds = pendingSubscribers.rows.map((row) => Number((row as { id: number }).id));
  const trialIds = pendingTrials.rows.map((row) => Number((row as { id: number }).id));
  if (!apply) {
    console.log(`Dry run: ${subscriberIds.length} subscriber and ${trialIds.length} trial email records need encryption.`);
    return;
  }

  const updated = await db.transaction(async (tx) => {
    const lockedSubscribers = await tx.select({
      id: subscribersTable.id,
      email: subscribersTable.email,
    }).from(subscribersTable).for("update");
    const lockedTrials = await tx.select({
      id: featureTrialsTable.id,
      email: featureTrialsTable.email,
      featureKey: featureTrialsTable.featureKey,
    }).from(featureTrialsTable).for("update");
    assertNoDuplicates(lockedSubscribers, "subscriber email");
    assertNoDuplicates(lockedTrials, "feature-trial email");

    const subscribersById = new Map(lockedSubscribers.map((row) => [row.id, row]));
    const trialsById = new Map(lockedTrials.map((row) => [row.id, row]));
    for (const id of subscriberIds) {
      const row = subscribersById.get(id);
      if (row?.email) {
        const email = normalized(row.email);
        await tx.update(subscribersTable).set({ email, emailIndex: email })
          .where(eq(subscribersTable.id, id));
      }
    }
    for (const id of trialIds) {
      const row = trialsById.get(id);
      if (row?.email) {
        const email = normalized(row.email);
        await tx.update(featureTrialsTable).set({ email, emailIndex: email })
          .where(and(eq(featureTrialsTable.id, id), eq(featureTrialsTable.featureKey, row.featureKey)));
      }
    }
    return { subscribers: subscriberIds.length, trials: trialIds.length };
  });
  console.log(`Encrypted ${updated.subscribers} subscriber and ${updated.trials} feature-trial email records.`);
}

run()
  .catch((error: unknown) => {
    console.error("Subscription email backfill stopped safely; no email values were logged.", error instanceof Error ? error.name : "UnknownError");
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
