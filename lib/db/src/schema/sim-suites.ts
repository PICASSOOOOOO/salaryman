import { pgTable, serial, varchar, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

/** SALARYMAN: who holds which suite, one holder per suite per city (user, Dec 17: one world). */
export const simSuitesTable = pgTable(
  "sim_suites",
  {
    id: serial("id").primaryKey(),
    city: varchar("city", { length: 16 }).notNull(),
    slotId: varchar("slot_id", { length: 16 }).notNull(),
    ownerUserId: varchar("owner_user_id", { length: 256 }).notNull(),
    name: varchar("name", { length: 24 }),
    logo: varchar("logo", { length: 120 }),
    image: text("image"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("sim_suites_city_slot").on(t.city, t.slotId)],
);
