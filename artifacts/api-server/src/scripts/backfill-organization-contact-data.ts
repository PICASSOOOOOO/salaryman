import { inArray, sql } from "drizzle-orm";
import { db, organizationsTable, pool } from "@workspace/db";

async function run(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("This script is development-only; production backfills require a separately approved process.");
  }
  const apply = process.argv.includes("--apply");
  const pendingResult = await db.execute(sql`
    SELECT id FROM organizations
    WHERE (business_address IS NOT NULL AND business_address NOT LIKE 'app:v2:%')
       OR (contact_email IS NOT NULL AND contact_email NOT LIKE 'app:v2:%')
       OR (contact_phone IS NOT NULL AND contact_phone NOT LIKE 'app:v2:%')
    ORDER BY id
  `);
  const ids = pendingResult.rows.map((row) => Number((row as { id: number }).id));
  if (!apply) {
    console.log(`Dry run: ${ids.length} organization contact records need encryption.`);
    return;
  }
  if (!ids.length) {
    console.log("Encrypted 0 organization contact records.");
    return;
  }

  const updated = await db.transaction(async (tx) => {
    const organizations = await tx.select({
      id: organizationsTable.id,
      businessAddress: organizationsTable.businessAddress,
      contactEmail: organizationsTable.contactEmail,
      contactPhone: organizationsTable.contactPhone,
    }).from(organizationsTable)
      .where(inArray(organizationsTable.id, ids))
      .for("update");

    for (const organization of organizations) {
      await tx.update(organizationsTable).set({
        businessAddress: organization.businessAddress,
        contactEmail: organization.contactEmail,
        contactPhone: organization.contactPhone,
      }).where(sql`${organizationsTable.id} = ${organization.id}`);
    }
    return organizations.length;
  });
  console.log(`Encrypted ${updated} organization contact records.`);
}

run()
  .catch((error: unknown) => {
    console.error("Organization contact-data backfill stopped safely; no contact values were logged.", error instanceof Error ? error.name : "UnknownError");
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
