// Order entry for Schwab-connected bots: every order type, OCO / trigger /
// bracket tickets, conditional orders and alerts.
//
//   GET    /bots/:id/trading/orders                       list tickets (?status=WORKING)
//   POST   /bots/:id/trading/orders/preview               validate + show Schwab JSON, sends nothing
//   POST   /bots/:id/trading/orders                       place { ticket } or { bracket }
//   POST   /bots/:id/trading/orders/:orderId/cancel
//   GET    /bots/:id/trading/conditional-orders
//   POST   /bots/:id/trading/conditional-orders           { symbol, condition, ticket | bracket, expiresAt? }
//   POST   /bots/:id/trading/conditional-orders/:coId/cancel
//   GET    /bots/:id/trading/alerts
//   POST   /bots/:id/trading/alerts                       { symbol, condition, message?, repeat?, cooldownMinutes? }
//   PATCH  /bots/:id/trading/alerts/:alertId              { status: "ACTIVE" | "DISABLED" }
//   DELETE /bots/:id/trading/alerts/:alertId

import { Router, type Request, type Response, type NextFunction } from "express";
import { and, desc, eq } from "drizzle-orm";
import {
  db, botsTable, botTradingAccountsTable, botPlatformConnectionsTable, botTradeStrategiesTable,
  botOrdersTable, botConditionalOrdersTable, botTradeAlertsTable,
} from "@workspace/db";
import { decryptCredentials } from "../lib/bot-crypto";
import { getQuotes, type SchwabCredentials } from "../lib/schwab-api";
import {
  parseOrderTicket, buildBracket, toSchwabOrder, checkSchwabCompatible, describeTicket, leaves,
  type OrderTicket,
} from "../lib/order-ticket";
import { submitTicket, cancelTicket, parseCondition } from "../lib/order-automation";

const router = Router();

function requireAuth(req: Request, res: Response, next: NextFunction) {
  if (!req.isAuthenticated || !req.isAuthenticated()) { res.status(401).json({ error: "Login required" }); return; }
  next();
}
const userIdOf = (req: Request) => (req as Request & { user?: { id?: string } }).user?.id ?? "";
const intParam = (v: string | string[] | undefined) => parseInt(Array.isArray(v) ? v[0] ?? "" : v ?? "", 10);

async function ownedBot(req: Request, res: Response, readOnly = false) {
  const botId = intParam(req.params.id);
  const [bot] = await db.select().from(botsTable).where(and(eq(botsTable.id, botId), eq(botsTable.ownerId, userIdOf(req))));
  if (!bot) { res.status(404).json({ error: "Bot not found" }); return null; }
  const allowed = readOnly ? ["trading_read", "trading_paper", "trading_execute"] : ["trading_paper", "trading_execute"];
  if (!bot.permissions.some(p => allowed.includes(p))) {
    res.status(403).json({ error: "Bot does not have trading permissions" });
    return null;
  }
  return bot;
}

/** Schwab credentials + account for a bot, or an error message. */
async function loadSchwab(botId: number): Promise<{ creds: SchwabCredentials; account: typeof botTradingAccountsTable.$inferSelect } | string> {
  const [account] = await db.select().from(botTradingAccountsTable).where(eq(botTradingAccountsTable.botId, botId));
  if (!account) return "Connect a Schwab account first";
  if (!account.encryptedAccessToken) return "Finish connecting Schwab (authorize the bot) first";
  const [conn] = await db.select().from(botPlatformConnectionsTable)
    .where(and(eq(botPlatformConnectionsTable.botId, botId), eq(botPlatformConnectionsTable.platform, "thinkorswim")));
  if (!conn?.credentials) return "thinkorswim platform not connected";
  try {
    const c = JSON.parse(decryptCredentials(conn.credentials)) as { appKey: string; appSecret: string };
    return { creds: { appKey: c.appKey, appSecret: c.appSecret }, account };
  } catch {
    return "Couldn't read the saved Schwab credentials — reconnect thinkorswim";
  }
}

async function killSwitchOn(botId: number): Promise<boolean> {
  const rows = await db.select({ k: botTradeStrategiesTable.killSwitch }).from(botTradeStrategiesTable)
    .where(eq(botTradeStrategiesTable.botId, botId));
  return rows.some(r => r.k);
}

/** Accepts { ticket } or { bracket: { symbol, quantity, entryType?, entryLimitPrice?, takeProfitPercent?, stopLossPercent?, trailingStopPercent?, side? } }. */
async function ticketFromBody(
  body: Record<string, unknown>,
  quoteFor: (symbol: string) => Promise<number>,
): Promise<{ ok: true; ticket: OrderTicket } | { ok: false; error: string }> {
  if (body.bracket && typeof body.bracket === "object") {
    const b = body.bracket as Record<string, unknown>;
    const symbol = String(b.symbol ?? "").trim().toUpperCase();
    const quantity = Number(b.quantity);
    if (!symbol || !Number.isInteger(quantity) || quantity < 1) return { ok: false, error: "bracket needs symbol and a whole-number quantity" };
    const entryType = b.entryType === "LIMIT" ? "LIMIT" : "MARKET";
    const entryLimitPrice = b.entryLimitPrice !== undefined ? Number(b.entryLimitPrice) : undefined;
    if (entryType === "LIMIT" && !(entryLimitPrice! > 0)) return { ok: false, error: "LIMIT bracket entry needs entryLimitPrice" };
    const pct = (k: string) => (b[k] === undefined ? undefined : Number(b[k]));
    const tp = pct("takeProfitPercent"), sl = pct("stopLossPercent"), tr = pct("trailingStopPercent");
    for (const [k, v] of [["takeProfitPercent", tp], ["stopLossPercent", sl], ["trailingStopPercent", tr]] as const) {
      if (v !== undefined && !(v > 0 && v < 100)) return { ok: false, error: `${k} must be between 0 and 100` };
    }
    if (!tp && !sl && !tr) return { ok: false, error: "bracket needs takeProfitPercent and/or stopLossPercent / trailingStopPercent" };
    const referencePrice = entryType === "LIMIT" ? entryLimitPrice! : await quoteFor(symbol);
    const built = buildBracket({
      symbol, quantity, side: b.side === "SELL_SHORT" ? "SELL_SHORT" : "BUY", entryType, entryLimitPrice,
      referencePrice, takeProfitPercent: tp, stopLossPercent: sl, trailingStopPercent: tr,
    });
    return { ok: true, ticket: built };
  }
  const parsed = parseOrderTicket(body.ticket);
  if (!parsed.ok) return parsed;
  const incompatible = checkSchwabCompatible(parsed.ticket);
  if (incompatible) return { ok: false, error: incompatible };
  return parsed;
}

// ── Orders ──────────────────────────────────────────────────────────────────

router.get("/bots/:id/trading/orders", requireAuth, async (req, res) => {
  try {
    const bot = await ownedBot(req, res); if (!bot) return;
    const status = typeof req.query.status === "string" ? req.query.status.toUpperCase() : null;
    const rows = await db.select().from(botOrdersTable)
      .where(status ? and(eq(botOrdersTable.botId, bot.id), eq(botOrdersTable.status, status)) : eq(botOrdersTable.botId, bot.id))
      .orderBy(desc(botOrdersTable.createdAt)).limit(200);
    res.json({ orders: rows });
  } catch (err) {
    console.error("Error listing orders:", err);
    res.status(500).json({ error: "Failed to list orders" });
  }
});

router.post("/bots/:id/trading/orders/preview", requireAuth, async (req, res) => {
  try {
    const bot = await ownedBot(req, res); if (!bot) return;
    const schwab = await loadSchwab(bot.id);
    const quoteFor = async (symbol: string) => {
      if (typeof schwab === "string") throw new Error(schwab);
      const q = await getQuotes(bot.id, schwab.creds.appKey, schwab.creds.appSecret, [symbol]);
      if (!q[symbol]) throw new Error(`No quote for ${symbol}`);
      return q[symbol].lastPrice;
    };
    const t = await ticketFromBody(req.body ?? {}, quoteFor);
    if (!t.ok) { res.status(400).json({ error: t.error }); return; }
    res.json({
      ticket: t.ticket,
      description: describeTicket(t.ticket),
      schwabOrder: toSchwabOrder(t.ticket),
      mode: typeof schwab === "string" ? "unknown" : schwab.account.isPaperMode ? "paper" : "live",
    });
  } catch (err) {
    res.status(400).json({ error: String((err as Error).message ?? err) });
  }
});

router.post("/bots/:id/trading/orders", requireAuth, async (req, res) => {
  try {
    const bot = await ownedBot(req, res); if (!bot) return;
    if (await killSwitchOn(bot.id)) { res.status(409).json({ error: "Kill switch is on — turn it off to place orders" }); return; }
    const schwab = await loadSchwab(bot.id);
    if (typeof schwab === "string") { res.status(400).json({ error: schwab }); return; }
    if (!schwab.account.isPaperMode && !bot.permissions.includes("trading_execute")) {
      res.status(403).json({ error: "Live orders need the trading_execute permission" }); return;
    }
    const quoteFor = async (symbol: string) => {
      const q = await getQuotes(bot.id, schwab.creds.appKey, schwab.creds.appSecret, [symbol]);
      if (!q[symbol]) throw new Error(`No quote for ${symbol}`);
      return q[symbol].lastPrice;
    };
    const t = await ticketFromBody(req.body ?? {}, quoteFor);
    if (!t.ok) { res.status(400).json({ error: t.error }); return; }
    const order = await submitTicket({ botId: bot.id, creds: schwab.creds, account: schwab.account, ticket: t.ticket, source: "manual" });
    res.json({ order });
  } catch (err) {
    console.error("Error placing order:", err);
    res.status(502).json({ error: String((err as Error).message ?? err) });
  }
});

router.post("/bots/:id/trading/orders/:orderId/cancel", requireAuth, async (req, res) => {
  try {
    const bot = await ownedBot(req, res); if (!bot) return;
    const [order] = await db.select().from(botOrdersTable)
      .where(and(eq(botOrdersTable.id, intParam(req.params.orderId)), eq(botOrdersTable.botId, bot.id)));
    if (!order) { res.status(404).json({ error: "Order not found" }); return; }
    const schwab = await loadSchwab(bot.id);
    if (typeof schwab === "string") {
      if (!order.isPaper) { res.status(400).json({ error: schwab }); return; }
    }
    const creds = typeof schwab === "string" ? { appKey: "", appSecret: "" } : schwab.creds;
    const account = typeof schwab === "string"
      ? ({ isPaperMode: true, schwabAccountHash: null } as unknown as typeof botTradingAccountsTable.$inferSelect)
      : schwab.account;
    const updated = await cancelTicket({ botId: bot.id, creds, account, order });
    res.json({ order: updated });
  } catch (err) {
    console.error("Error cancelling order:", err);
    res.status(502).json({ error: String((err as Error).message ?? err) });
  }
});

// ── Conditional orders ──────────────────────────────────────────────────────

router.get("/bots/:id/trading/conditional-orders", requireAuth, async (req, res) => {
  try {
    const bot = await ownedBot(req, res); if (!bot) return;
    const rows = await db.select().from(botConditionalOrdersTable)
      .where(eq(botConditionalOrdersTable.botId, bot.id)).orderBy(desc(botConditionalOrdersTable.createdAt)).limit(200);
    res.json({ conditionalOrders: rows });
  } catch (err) {
    console.error("Error listing conditional orders:", err);
    res.status(500).json({ error: "Failed to list conditional orders" });
  }
});

router.post("/bots/:id/trading/conditional-orders", requireAuth, async (req, res) => {
  try {
    const bot = await ownedBot(req, res); if (!bot) return;
    if (await killSwitchOn(bot.id)) { res.status(409).json({ error: "Kill switch is on — turn it off to add conditional orders" }); return; }
    const body = (req.body ?? {}) as Record<string, unknown>;
    const symbol = String(body.symbol ?? "").trim().toUpperCase();
    if (!/^[A-Z0-9.\/^-]{1,12}$/.test(symbol)) { res.status(400).json({ error: "symbol is required" }); return; }
    const cond = parseCondition(body.condition);
    if (!cond.ok) { res.status(400).json({ error: cond.error }); return; }
    if (body.bracket && (body.bracket as Record<string, unknown>).entryType !== "LIMIT") {
      // Market bracket exits are priced when the condition fires, not now.
      res.status(400).json({ error: "For conditional brackets use a full ticket, or a LIMIT bracket entry" }); return;
    }
    const t = await ticketFromBody(body, async () => { throw new Error("unreachable"); });
    if (!t.ok) { res.status(400).json({ error: t.error }); return; }
    if (!leaves(t.ticket).some(l => l.symbol === symbol)) {
      res.status(400).json({ error: `The order must trade ${symbol} (the symbol the condition watches)` }); return;
    }
    let expiresAt: Date | null = null;
    if (body.expiresAt) {
      expiresAt = new Date(String(body.expiresAt));
      if (Number.isNaN(expiresAt.getTime()) || expiresAt <= new Date()) { res.status(400).json({ error: "expiresAt must be a future date/time" }); return; }
    }
    const [row] = await db.insert(botConditionalOrdersTable).values({
      botId: bot.id, symbol, condition: cond.condition as unknown as Record<string, unknown>,
      ticket: t.ticket as unknown as Record<string, unknown>, expiresAt,
    }).returning();
    res.json({ conditionalOrder: row, description: `When ${cond.condition.rules.length} condition(s) on ${symbol} are met → ${describeTicket(t.ticket)}` });
  } catch (err) {
    console.error("Error creating conditional order:", err);
    res.status(500).json({ error: "Failed to create conditional order" });
  }
});

router.post("/bots/:id/trading/conditional-orders/:coId/cancel", requireAuth, async (req, res) => {
  try {
    const bot = await ownedBot(req, res); if (!bot) return;
    const [row] = await db.update(botConditionalOrdersTable).set({ status: "CANCELED" })
      .where(and(eq(botConditionalOrdersTable.id, intParam(req.params.coId)), eq(botConditionalOrdersTable.botId, bot.id),
        eq(botConditionalOrdersTable.status, "PENDING")))
      .returning();
    if (!row) { res.status(404).json({ error: "No pending conditional order with that id" }); return; }
    res.json({ conditionalOrder: row });
  } catch (err) {
    console.error("Error cancelling conditional order:", err);
    res.status(500).json({ error: "Failed to cancel conditional order" });
  }
});

// ── Alerts ──────────────────────────────────────────────────────────────────

router.get("/bots/:id/trading/alerts", requireAuth, async (req, res) => {
  try {
    const bot = await ownedBot(req, res); if (!bot) return;
    const rows = await db.select().from(botTradeAlertsTable)
      .where(eq(botTradeAlertsTable.botId, bot.id)).orderBy(desc(botTradeAlertsTable.createdAt)).limit(200);
    res.json({ alerts: rows });
  } catch (err) {
    console.error("Error listing alerts:", err);
    res.status(500).json({ error: "Failed to list alerts" });
  }
});

router.post("/bots/:id/trading/alerts", requireAuth, async (req, res) => {
  try {
    const bot = await ownedBot(req, res); if (!bot) return;
    const body = (req.body ?? {}) as Record<string, unknown>;
    const symbol = String(body.symbol ?? "").trim().toUpperCase();
    if (!/^[A-Z0-9.\/^-]{1,12}$/.test(symbol)) { res.status(400).json({ error: "symbol is required" }); return; }
    const cond = parseCondition(body.condition);
    if (!cond.ok) { res.status(400).json({ error: cond.error }); return; }
    const repeat = body.repeat === "always" ? "always" : "once";
    const cooldownMinutes = body.cooldownMinutes === undefined ? 30 : Number(body.cooldownMinutes);
    if (!Number.isInteger(cooldownMinutes) || cooldownMinutes < 5 || cooldownMinutes > 7 * 24 * 60) {
      res.status(400).json({ error: "cooldownMinutes must be a whole number from 5 to 10080" }); return;
    }
    const [row] = await db.insert(botTradeAlertsTable).values({
      botId: bot.id, symbol, condition: cond.condition as unknown as Record<string, unknown>,
      message: String(body.message ?? "").slice(0, 280), repeat, cooldownMinutes,
    }).returning();
    res.json({ alert: row });
  } catch (err) {
    console.error("Error creating alert:", err);
    res.status(500).json({ error: "Failed to create alert" });
  }
});

router.patch("/bots/:id/trading/alerts/:alertId", requireAuth, async (req, res) => {
  try {
    const bot = await ownedBot(req, res); if (!bot) return;
    const status = req.body?.status;
    if (status !== "ACTIVE" && status !== "DISABLED") { res.status(400).json({ error: 'status must be "ACTIVE" or "DISABLED"' }); return; }
    const [row] = await db.update(botTradeAlertsTable).set({ status })
      .where(and(eq(botTradeAlertsTable.id, intParam(req.params.alertId)), eq(botTradeAlertsTable.botId, bot.id))).returning();
    if (!row) { res.status(404).json({ error: "Alert not found" }); return; }
    res.json({ alert: row });
  } catch (err) {
    console.error("Error updating alert:", err);
    res.status(500).json({ error: "Failed to update alert" });
  }
});

router.delete("/bots/:id/trading/alerts/:alertId", requireAuth, async (req, res) => {
  try {
    const bot = await ownedBot(req, res); if (!bot) return;
    const [row] = await db.delete(botTradeAlertsTable)
      .where(and(eq(botTradeAlertsTable.id, intParam(req.params.alertId)), eq(botTradeAlertsTable.botId, bot.id))).returning();
    if (!row) { res.status(404).json({ error: "Alert not found" }); return; }
    res.json({ success: true });
  } catch (err) {
    console.error("Error deleting alert:", err);
    res.status(500).json({ error: "Failed to delete alert" });
  }
});

export default router;

// Shared with the trading workspace routes.
export { requireAuth, userIdOf, intParam, ownedBot, loadSchwab, killSwitchOn };
