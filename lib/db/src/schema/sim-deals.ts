import { pgTable, serial, varchar, integer, timestamp, index } from "drizzle-orm/pg-core";

/**
 * SALARYMAN: deals between players (user, Dec 17: players lending to and investing in each other). A lender or investor
 * offers ƒ to a player standing on the same floor; the other accepts or declines; the borrower repays toward what is
 * owed; the lender claims repayments (or a refund for a declined or cancelled offer). Each step is a guarded status
 * change on the server, so money moves once.
 */
export const simDealsTable = pgTable(
  "sim_deals",
  {
    id: serial("id").primaryKey(),
    city: varchar("city", { length: 16 }).notNull(),
    kind: varchar("kind", { length: 12 }).notNull(), // "loan" | "invest"
    fromUserId: varchar("from_user_id", { length: 256 }).notNull(),
    fromName: varchar("from_name", { length: 24 }).notNull(),
    toUserId: varchar("to_user_id", { length: 256 }).notNull(),
    toName: varchar("to_name", { length: 24 }).notNull(),
    amount: integer("amount").notNull(),
    owe: integer("owe").notNull(),
    due: timestamp("due", { withTimezone: true }).notNull(),
    // offered -> accepted -> repaid | declined | cancelled; a late accepted deal can go to the family (family -> family-paid)
    status: varchar("status", { length: 12 }).notNull().default("offered"),
    repaid: integer("repaid").notNull().default(0),
    lenderClaimed: integer("lender_claimed").notNull().default(0),
    refunded: integer("refunded").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("sim_deals_from_idx").on(t.fromUserId), index("sim_deals_to_idx").on(t.toUserId)],
);
