import { pgTable, varchar, timestamp, boolean } from "drizzle-orm/pg-core";

/**
 * SALARYMAN: real enterprises inside the tower (user, Dec 18: ORIGINAL PAINT is the owner's own real company). A shop
 * keyed by its brand can be claimed in game by the owner; NPCs keep running it, and players at its counter can send a
 * real-sale inquiry that reaches the claimant as a notification. `siteUrl` is the real store, shown only while `siteOn`.
 */
export const simEnterprisesTable = pgTable("sim_enterprises", {
  brand: varchar("brand", { length: 60 }).primaryKey(),
  ownerUserId: varchar("owner_user_id", { length: 256 }).notNull(),
  ownerName: varchar("owner_name", { length: 24 }).notNull(),
  siteUrl: varchar("site_url", { length: 300 }),
  siteOn: boolean("site_on").notNull().default(false),
  claimedAt: timestamp("claimed_at", { withTimezone: true }).notNull().defaultNow(),
});
