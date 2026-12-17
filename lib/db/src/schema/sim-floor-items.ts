import { pgTable, serial, varchar, integer, boolean, timestamp, uniqueIndex, index } from "drizzle-orm/pg-core";

/**
 * SALARYMAN: things lying on a floor, shared by everyone on this server (user, Dec 17: "one piece of trash left by one
 * user on a phone shows up on everyone's play"). Litter, dropped items, dropped cash and the hall lamps. A removed item
 * keeps its row (removed = true) for a while so every client hears that it is gone.
 */
export const simFloorItemsTable = pgTable(
  "sim_floor_items",
  {
    id: serial("id").primaryKey(),
    /** the city this floor is in: every city is its own persistent tower, fixed on the player's account */
    city: varchar("city", { length: 16 }).notNull().default(""),
    floorId: varchar("floor_id", { length: 8 }).notNull(),
    itemId: varchar("item_id", { length: 96 }).notNull(),
    sprite: varchar("sprite", { length: 48 }).notNull(),
    x: integer("x").notNull(),
    y: integer("y").notNull(),
    interaction: varchar("interaction", { length: 16 }),
    fiat: integer("fiat"),
    removed: boolean("removed").notNull().default(false),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("sim_floor_items_city_floor_item").on(t.city, t.floorId, t.itemId), index("sim_floor_items_city_floor_updated").on(t.city, t.floorId, t.updatedAt)],
);
export type SimFloorItem = typeof simFloorItemsTable.$inferSelect;
