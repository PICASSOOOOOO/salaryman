import { pgTable, serial, varchar, text, timestamp, smallint, index } from "drizzle-orm/pg-core";

// Public /feedback page submissions (anyone, no sign-in). Separate from
// feedback_reports, which is the signed-in bug/error triage inbox.
export const feedbackTable = pgTable("feedback", {
  id: serial("id").primaryKey(),
  uses: varchar("uses", { length: 16 }).notNull(),
  rating: smallint("rating"),
  message: text("message").notNull(),
  name: varchar("name", { length: 200 }),
  email: varchar("email", { length: 320 }),
  version: varchar("version", { length: 50 }),
  pageUrl: varchar("page_url", { length: 500 }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (table) => [
  index("feedback_created_at_idx").on(table.createdAt),
]);

export type Feedback = typeof feedbackTable.$inferSelect;
