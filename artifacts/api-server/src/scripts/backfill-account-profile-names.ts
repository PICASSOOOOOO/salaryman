import { inArray, sql } from "drizzle-orm";
import { db, pool, usersTable } from "@workspace/db";

async function run(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("This script is development-only; production backfills require a separately approved process.");
  }
  const apply = process.argv.includes("--apply");
  const pendingResult = await db.execute(sql`
    SELECT id FROM users
    WHERE (first_name IS NOT NULL AND first_name NOT LIKE 'app:v2:%')
       OR (last_name IS NOT NULL AND last_name NOT LIKE 'app:v2:%')
    ORDER BY id
  `);
  const ids = pendingResult.rows.map((row) => String((row as { id: string }).id));
  if (!apply) {
    console.log(`Dry run: ${ids.length} account profile-name records need encryption.`);
    return;
  }
  if (!ids.length) {
    console.log("Encrypted 0 account profile-name records.");
    return;
  }

  const updated = await db.transaction(async (tx) => {
    const users = await tx.select({
      id: usersTable.id,
      firstName: usersTable.firstName,
      lastName: usersTable.lastName,
    }).from(usersTable)
      .where(inArray(usersTable.id, ids))
      .for("update");
    for (const user of users) {
      await tx.update(usersTable).set({
        firstName: user.firstName,
        lastName: user.lastName,
      }).where(sql`${usersTable.id} = ${user.id}`);
    }
    return users.length;
  });
  console.log(`Encrypted ${updated} account profile-name records.`);
}

run()
  .catch((error: unknown) => {
    console.error("Account profile-name backfill stopped safely; no name values were logged.", error instanceof Error ? error.name : "UnknownError");
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
