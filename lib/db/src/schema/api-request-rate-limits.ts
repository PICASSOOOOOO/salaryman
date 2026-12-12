import { createInsertSchema } from "drizzle-zod";
import { index, integer, pgTable, timestamp, varchar } from "drizzle-orm/pg-core";
import { z } from "zod/v4";

export const apiRequestRateLimitsTable = pgTable(
  "api_request_rate_limits",
  {
    keyHash: varchar("key_hash", { length: 64 }).primaryKey(),
    requestCount: integer("request_count").notNull(),
    windowExpiresAt: timestamp("window_expires_at", { withTimezone: true }).notNull(),
  },
  (table) => ({
    expiresAtIdx: index("api_request_rate_limits_expires_at_idx").on(table.windowExpiresAt),
  }),
);

export const insertApiRequestRateLimitSchema = createInsertSchema(apiRequestRateLimitsTable);
export type InsertApiRequestRateLimit = z.infer<typeof insertApiRequestRateLimitSchema>;
export type ApiRequestRateLimit = typeof apiRequestRateLimitsTable.$inferSelect;
