import { pgTable, serial, text, timestamp, uniqueIndex } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod/v4";
import { blindIndexColumn, encryptedTextColumn } from "../encrypted-column";

export const subscribersTable = pgTable("subscribers", {
  id: serial("id").primaryKey(),
  email: encryptedTextColumn("email", "subscribers.email").notNull(),
  emailIndex: blindIndexColumn("email_index", "subscribers.email.index"),
  source: text("source").notNull().default("cover"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (t) => [
  uniqueIndex("subscribers_email_index_unique_idx").on(t.emailIndex),
]);

export const insertSubscriberSchema = createInsertSchema(subscribersTable).omit({ id: true, createdAt: true });
export type InsertSubscriber = z.infer<typeof insertSubscriberSchema>;
export type Subscriber = typeof subscribersTable.$inferSelect;
