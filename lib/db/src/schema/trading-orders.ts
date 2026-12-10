import { pgTable, serial, text, timestamp, integer, boolean, jsonb, varchar, index } from "drizzle-orm/pg-core";
import { botsTable } from "./bots";

// Order tickets a bot has sent (live → tracked at Schwab; paper → simulated).
// `ticket` is an OrderTicket (artifacts/api-server/src/lib/order-ticket.ts).
export const botOrdersTable = pgTable("bot_orders", {
  id: serial("id").primaryKey(),
  botId: integer("bot_id").notNull().references(() => botsTable.id, { onDelete: "cascade" }),
  source: varchar("source", { length: 20 }).notNull().default("manual"), // manual | conditional
  symbol: text("symbol").notNull(),
  description: text("description").notNull().default(""),
  ticket: jsonb("ticket").$type<Record<string, unknown>>().notNull(),
  isPaper: boolean("is_paper").notNull().default(true),
  status: varchar("status", { length: 20 }).notNull().default("WORKING"), // WORKING | FILLED | CANCELED | REJECTED | EXPIRED
  brokerOrderId: text("broker_order_id"),
  simState: jsonb("sim_state").$type<Record<string, unknown>>(),
  fills: jsonb("fills").$type<Array<Record<string, unknown>>>().notNull().default([]),
  error: text("error"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull().$onUpdate(() => new Date()),
  closedAt: timestamp("closed_at", { withTimezone: true }),
}, (t) => [index("bot_orders_bot_status_idx").on(t.botId, t.status)]);

export type BotOrder = typeof botOrdersTable.$inferSelect;

// Orders that wait for a study condition, then submit (like thinkorswim conditional orders).
// `condition` is a RuleGroup (artifacts/api-server/src/lib/custom-strategy.ts).
export const botConditionalOrdersTable = pgTable("bot_conditional_orders", {
  id: serial("id").primaryKey(),
  botId: integer("bot_id").notNull().references(() => botsTable.id, { onDelete: "cascade" }),
  symbol: text("symbol").notNull(),
  condition: jsonb("condition").$type<Record<string, unknown>>().notNull(),
  ticket: jsonb("ticket").$type<Record<string, unknown>>().notNull(),
  status: varchar("status", { length: 20 }).notNull().default("PENDING"), // PENDING | TRIGGERED | CANCELED | EXPIRED | FAILED
  expiresAt: timestamp("expires_at", { withTimezone: true }),
  triggeredAt: timestamp("triggered_at", { withTimezone: true }),
  orderId: integer("order_id").references(() => botOrdersTable.id, { onDelete: "set null" }),
  lastCheckedAt: timestamp("last_checked_at", { withTimezone: true }),
  lastResult: text("last_result"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("bot_conditional_orders_bot_status_idx").on(t.botId, t.status)]);

export type BotConditionalOrder = typeof botConditionalOrdersTable.$inferSelect;

// Price / study alerts. `repeat`: "once" disables after firing; "always" re-arms after the cooldown.
export const botTradeAlertsTable = pgTable("bot_trade_alerts", {
  id: serial("id").primaryKey(),
  botId: integer("bot_id").notNull().references(() => botsTable.id, { onDelete: "cascade" }),
  symbol: text("symbol").notNull(),
  condition: jsonb("condition").$type<Record<string, unknown>>().notNull(),
  message: text("message").notNull().default(""),
  repeat: varchar("repeat", { length: 10 }).notNull().default("once"),
  cooldownMinutes: integer("cooldown_minutes").notNull().default(30),
  status: varchar("status", { length: 20 }).notNull().default("ACTIVE"), // ACTIVE | TRIGGERED | DISABLED
  lastTriggeredAt: timestamp("last_triggered_at", { withTimezone: true }),
  triggerCount: integer("trigger_count").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
}, (t) => [index("bot_trade_alerts_bot_status_idx").on(t.botId, t.status)]);

export type BotTradeAlert = typeof botTradeAlertsTable.$inferSelect;
