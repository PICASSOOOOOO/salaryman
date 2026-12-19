import { pgTable, serial, varchar, integer, text, timestamp, index } from "drizzle-orm/pg-core";

/**
 * SALARYMAN: the second-hand marketplace (user, Dec 19: "only a finite amount of vehicles are available for sale, so
 * there's a secondary vehicle marketplace"; "make a second hand marketplace for people to sell and post whatever").
 * A seller lists an item (it leaves their hands and waits here); a buyer in the same city buys it once; the seller
 * collects the price, less the market's fee. Every step is a guarded status change, so an item sells once.
 */
export const simListingsTable = pgTable(
  "sim_listings",
  {
    id: serial("id").primaryKey(),
    city: varchar("city", { length: 16 }).notNull(),
    sellerUserId: varchar("seller_user_id", { length: 256 }).notNull(),
    sellerName: varchar("seller_name", { length: 24 }).notNull(),
    item: varchar("item", { length: 48 }).notNull(),
    // "ride" (a scooter, cart or cargo truck, with its record in data) or "item"
    kind: varchar("kind", { length: 8 }).notNull().default("item"),
    data: text("data"),
    note: varchar("note", { length: 120 }),
    price: integer("price").notNull(),
    // listed -> sold -> paid (the seller collected) | withdrawn
    status: varchar("status", { length: 10 }).notNull().default("listed"),
    buyerUserId: varchar("buyer_user_id", { length: 256 }),
    buyerName: varchar("buyer_name", { length: 24 }),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    soldAt: timestamp("sold_at", { withTimezone: true }),
  },
  (t) => [index("sim_listings_city_status").on(t.city, t.status), index("sim_listings_seller").on(t.sellerUserId)],
);
