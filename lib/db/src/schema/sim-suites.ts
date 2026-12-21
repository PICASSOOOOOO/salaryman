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
    /** the company (org) the suite belongs to, if any (user, Dec 21: offices belong to the company) */
    orgId: integer("org_id"),
    /** 1 when the company took the suite itself (paid from its account), not a player's own lease (user, Dec 21) */
    companyHeld: integer("company_held"),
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

/** SALARYMAN: ranks in a company's chain of command (user, Dec 21). 0 CEO is the org owner and is never stored;
 *  1 DIGITAL MANAGER, 2 DIRECTOR, 3 MANAGER, 4 SUPERVISOR, 5 EMPLOYEE (members without a row). */
export const simOrgRanksTable = pgTable(
  "sim_org_ranks",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull(),
    userId: varchar("user_id", { length: 256 }).notNull(),
    rank: integer("rank").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("sim_org_ranks_org_user").on(t.orgId, t.userId)],
);

/** SALARYMAN: a company's Banco Ombra business account (user, Dec 21: "a company account" pays for the company's suites). */
export const simOrgAccountsTable = pgTable(
  "sim_org_accounts",
  {
    id: serial("id").primaryKey(),
    orgId: integer("org_id").notNull(),
    balance: integer("balance").notNull().default(0),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("sim_org_accounts_org").on(t.orgId)],
);
/** Every movement in or out of a company account, newest kept for the statement. */
export const simOrgLedgerTable = pgTable("sim_org_ledger", {
  id: serial("id").primaryKey(),
  orgId: integer("org_id").notNull(),
  userName: varchar("user_name", { length: 40 }).notNull(),
  amount: integer("amount").notNull(),
  note: varchar("note", { length: 80 }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});
