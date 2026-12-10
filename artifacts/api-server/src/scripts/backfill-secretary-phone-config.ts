import { inArray, sql } from "drizzle-orm";
import { db, pool, secretaryConfigTable } from "@workspace/db";

async function run(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("This script is development-only; production backfills require a separately approved process.");
  }

  const apply = process.argv.includes("--apply");
  const pendingResult = await db.execute(sql`
    SELECT id FROM secretary_config
    WHERE (greeting_script IS NOT NULL AND greeting_script NOT LIKE 'app:v2:%')
       OR (screening_rules IS NOT NULL AND screening_rules NOT LIKE 'app:v2:%')
       OR (routing_instructions IS NOT NULL AND routing_instructions NOT LIKE 'app:v2:%')
       OR (forward_to_number IS NOT NULL AND forward_to_number NOT LIKE 'app:v2:%')
    ORDER BY id
  `);
  const ids = pendingResult.rows.map((row) => Number((row as { id: number }).id));

  if (!apply) {
    console.log(`Dry run: ${ids.length} call-assistant configuration records need encryption.`);
    return;
  }
  if (!ids.length) {
    console.log("Encrypted 0 call-assistant configuration records.");
    return;
  }

  const updated = await db.transaction(async (tx) => {
    const configs = await tx.select({
      id: secretaryConfigTable.id,
      greetingScript: secretaryConfigTable.greetingScript,
      screeningRules: secretaryConfigTable.screeningRules,
      routingInstructions: secretaryConfigTable.routingInstructions,
      forwardToNumber: secretaryConfigTable.forwardToNumber,
    }).from(secretaryConfigTable)
      .where(inArray(secretaryConfigTable.id, ids))
      .for("update");

    for (const config of configs) {
      await tx.update(secretaryConfigTable).set({
        greetingScript: config.greetingScript,
        screeningRules: config.screeningRules,
        routingInstructions: config.routingInstructions,
        forwardToNumber: config.forwardToNumber,
      }).where(sql`${secretaryConfigTable.id} = ${config.id}`);
    }
    return configs.length;
  });
  console.log(`Encrypted ${updated} call-assistant configuration records.`);
}

run()
  .catch((error: unknown) => {
    console.error(
      "Call-assistant configuration backfill stopped safely; no phone values were logged.",
      error instanceof Error ? error.name : "UnknownError",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
