import { pgTable, serial, varchar, integer, timestamp, index } from "drizzle-orm/pg-core";

/**
 * SALARYMAN: payout requests (user, Dec 18: "only earned cash, not grant cash or Pablo Corp"; it "needs to go through a legit
 * company's payroll system and be issued a 1099 if in America or according to their country's laws"; "depends on that
 * legit company that they worked for; we don't get involved; we just want the system in place"). Records only: a player
 * asks the org they worked for to pay out ƒ they earned with it; the org's owner sees the request, exports it for their
 * own payroll, and marks it paid or declined. salaryman never moves real money and never files tax forms.
 */
export const simPayoutsTable = pgTable(
  "sim_payout_requests",
  {
    id: serial("id").primaryKey(),
    userId: varchar("user_id", { length: 256 }).notNull(),
    userName: varchar("user_name", { length: 24 }).notNull(),
    orgId: integer("org_id").notNull(),
    orgName: varchar("org_name", { length: 120 }).notNull(),
    amount: integer("amount").notNull(),
    // requested -> paid | declined
    status: varchar("status", { length: 12 }).notNull().default("requested"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (t) => [index("sim_payouts_user_idx").on(t.userId), index("sim_payouts_org_idx").on(t.orgId)],
);
