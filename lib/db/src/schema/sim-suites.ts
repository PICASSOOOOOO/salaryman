import { pgTable, serial, varchar, text, integer, timestamp, uniqueIndex } from "drizzle-orm/pg-core";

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
    /** what the holder built inside (walls, doors, desks, chairs, plants): every visitor sees the same layout */
    layout: text("layout"),
    /** the public card at the door (JSON: about, phone, access open | appointment | invite) */
    card: text("card"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("sim_suites_city_slot").on(t.city, t.slotId)],
);

/** SALARYMAN: what is on each shop's shelves, shared by the whole city (user, Dec 17: "every purchase is unique"). */
export const simShelvesTable = pgTable(
  "sim_shelves",
  {
    id: serial("id").primaryKey(),
    city: varchar("city", { length: 16 }).notNull(),
    shop: varchar("shop", { length: 48 }).notNull(),
    item: varchar("item", { length: 48 }).notNull(),
    count: integer("count").notNull(),
    cap: integer("cap").notNull(),
    /** stock tops up from the B1 dock by the hour since this moment */
    stockedAt: timestamp("stocked_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("sim_shelves_city_shop_item").on(t.city, t.shop, t.item)],
);
