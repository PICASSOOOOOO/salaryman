import { describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { db, contactsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import {
  backfillContactRowInTransaction,
  getCrmPhoneBackfillStatus,
} from "./crm-phone-data-backfill";

describe("CRM and phone data backfill", () => {
  it("reports schema readiness and aggregate counts without returning row data", async () => {
    const status = await getCrmPhoneBackfillStatus();
    expect(status.ready).toBe(true);
    expect(status.missingColumns).toEqual([]);
    expect(Object.keys(status.legacyRowsByTable)).toEqual([
      "contacts",
      "contact_interactions",
      "lead_imports",
      "lead_records",
      "lead_notes",
      "crm_activities",
      "call_history",
      "voicemails",
      "pablo_call_sessions",
      "phone_numbers",
      "secretary_config",
      "dialing_sessions",
      "conference_rooms",
      "pablo_outbound_campaigns",
      "call_center_agents",
      "inbound_screenings",
    ]);
    for (const count of Object.values(status.legacyRowsByTable)) {
      expect(Number.isSafeInteger(count)).toBe(true);
      expect(count).toBeGreaterThanOrEqual(0);
    }
  });

  it("encrypts a legacy contact row and rebuilds its indexes, then rolls back the fixture", async () => {
    await expect(db.transaction(async (tx) => {
      const [fixture] = await tx.insert(contactsTable).values({
        userId: `backfill-test-${randomUUID()}`,
        name: "Synthetic legacy contact",
        email: "legacy-fixture@example.test",
        phone: "+15550000009",
      }).returning({ id: contactsTable.id });

      await tx.execute(sql`
        UPDATE contacts
        SET name = 'Synthetic legacy contact',
            email = 'legacy-fixture@example.test',
            phone = '+15550000009',
            email_index = NULL,
            phone_index = NULL
        WHERE id = ${fixture.id}
      `);

      await backfillContactRowInTransaction(tx, fixture.id);

      const [decrypted] = await tx.select().from(contactsTable)
        .where(eq(contactsTable.id, fixture.id)).limit(1);
      expect(decrypted.name).toBe("Synthetic legacy contact");
      expect(decrypted.email).toBe("legacy-fixture@example.test");
      expect(decrypted.phone).toBe("+15550000009");

      const rawResult = await tx.execute(sql`
        SELECT name, email, phone, email_index, phone_index
        FROM contacts
        WHERE id = ${fixture.id}
      `);
      const raw = (rawResult as { rows: Array<Record<string, unknown>> }).rows[0];
      expect(String(raw.name)).toMatch(/^app:v2:/);
      expect(String(raw.email)).toMatch(/^app:v2:/);
      expect(String(raw.phone)).toMatch(/^app:v2:/);
      expect(String(raw.email_index)).toMatch(/^[A-Za-z0-9_-]{1,32}:[a-f0-9]{64}$/);
      expect(String(raw.phone_index)).toMatch(/^[A-Za-z0-9_-]{1,32}:[a-f0-9]{64}$/);

      throw new Error("rollback test fixture");
    })).rejects.toThrow("rollback test fixture");
  });
});
