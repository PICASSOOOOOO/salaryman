// Order automation for Schwab-connected bots — runs on every [TRADING_SCAN]:
//   • tracks working order tickets (live: polls Schwab; paper: simulates fills)
//   • fires conditional orders when their study condition becomes true
//   • fires price / study alerts
// and provides the broker-side bracket used to protect bot entries.

import { and, eq, gte, inArray } from "drizzle-orm";
import {
  db, botsTable, botOrdersTable, botConditionalOrdersTable, botTradeAlertsTable, botTradeStrategiesTable, botTradeLogTable,
  type BotOrder, type BotTradingAccount,
} from "@workspace/db";
import type { IncomingMessage } from "./bot-connectors";
import {
  getQuotes, getPriceHistory, isMarketOpen, placeRawOrder, getOrder, getRecentOrdersRaw, cancelOrder,
  type SchwabCandle, type SchwabCredentials,
} from "./schwab-api";
import {
  type OrderTicket, parseOrderTicket, toSchwabOrder, leaves, primarySymbol, describeTicket, buildBracket,
} from "./order-ticket";
import { initState, stepTicket, cancelState, isDone, type NodeState, type SimQuote, type SimFill } from "./paper-order-sim";
import {
  flattenOrders, overallStatus, summarizeBracket, matchRecentOrder, WORKING_STATUSES, type BracketSummary,
} from "./broker-order-tree";
import { evaluateGroup, parseCustomStrategyParams, type RuleGroup } from "./custom-strategy";

type OnMessage = (msg: IncomingMessage) => Promise<void>;

const say = (onMessage: OnMessage | undefined, text: string) =>
  onMessage?.({ platform: "thinkorswim", externalUserId: "system", text }).catch(() => {});

function isLive(account: BotTradingAccount): boolean {
  return !account.isPaperMode && !!account.schwabAccountHash;
}

/** Validates a rule group using the same rules as the Custom Rules strategy. */
export function parseCondition(raw: unknown): { ok: true; condition: RuleGroup } | { ok: false; error: string } {
  const r = parseCustomStrategyParams({ entry: raw });
  if (!r.ok) return { ok: false, error: r.error.replace(/^entry/, "condition") };
  return { ok: true, condition: r.params.entry };
}

async function simQuotes(botId: number, creds: SchwabCredentials, symbols: string[]): Promise<Record<string, SimQuote>> {
  if (symbols.length === 0) return {};
  const q = await getQuotes(botId, creds.appKey, creds.appSecret, [...new Set(symbols)]);
  const out: Record<string, SimQuote> = {};
  for (const [sym, v] of Object.entries(q)) out[sym] = { last: v.lastPrice, bid: v.bidPrice, ask: v.askPrice };
  return out;
}

function fillText(f: SimFill | { side: string; quantity: number; symbol: string; price: number | null }): string {
  return `${f.side} ${f.quantity}x ${f.symbol} @ ${f.price === null ? "market" : `$${f.price.toFixed(2)}`}`;
}

// ── Submit / cancel ─────────────────────────────────────────────────────────

/** Sends a ticket to Schwab (live) or the paper simulator, and records it. */
export async function submitTicket(opts: {
  botId: number;
  creds: SchwabCredentials;
  account: BotTradingAccount;
  ticket: OrderTicket;
  source: "manual" | "conditional";
  onMessage?: OnMessage;
}): Promise<BotOrder> {
  const { botId, creds, account, ticket, source, onMessage } = opts;
  const symbol = primarySymbol(ticket);
  const description = describeTicket(ticket);
  const live = isLive(account);

  if (!account.isPaperMode && !account.schwabAccountHash) {
    throw new Error("Live trading is selected, but no Schwab account is available. Order was not placed.");
  }
  if (live) {
    await checkLiveTicketRisk(botId, creds, account, ticket);
    const placedAt = Date.now();
    const result = await placeRawOrder(botId, creds.appKey, creds.appSecret, account.schwabAccountHash!, toSchwabOrder(ticket));
    let brokerOrderId = result.orderId;
    if (!brokerOrderId) {
      const first = leaves(ticket)[0];
      const recent = await getRecentOrdersRaw(botId, creds.appKey, creds.appSecret, account.schwabAccountHash!, 10 * 60_000).catch(() => []);
      brokerOrderId = matchRecentOrder(recent, first.symbol, first.side, first.quantity, placedAt) ?? "";
    }
    const [row] = await db.insert(botOrdersTable).values({
      botId, source, symbol, description, ticket: ticket as unknown as Record<string, unknown>,
      isPaper: false, status: "WORKING", brokerOrderId: brokerOrderId || null,
      error: brokerOrderId ? null : "Placed at Schwab, but its order ID couldn't be found — check thinkorswim for its status.",
    }).returning();
    await say(onMessage, `[ORDER_PLACED] [LIVE] ${description}${brokerOrderId ? ` (Schwab #${brokerOrderId})` : ""}`);
    return row;
  }

  // Paper: start the simulation and give market orders their first chance to fill now.
  const state = initState(ticket);
  const quotes = await simQuotes(botId, creds, leaves(ticket).map(l => l.symbol)).catch(() => ({}));
  const fills = stepTicket(ticket, state, quotes);
  const [row] = await db.insert(botOrdersTable).values({
    botId, source, symbol, description, ticket: ticket as unknown as Record<string, unknown>,
    isPaper: true, status: isDone(state) ? state.status : "WORKING",
    simState: state as unknown as Record<string, unknown>,
    fills: fills as unknown as Array<Record<string, unknown>>,
    closedAt: isDone(state) ? new Date() : null,
  }).returning();
  await say(onMessage, `[ORDER_PLACED] [PAPER] ${description}`);
  for (const f of fills) await say(onMessage, `[ORDER_FILLED] [PAPER] ${fillText(f)}`);
  return row;
}

/**
 * The ticket UI is an additional review step, not a server-side risk control.
 * Before any live manual/conditional ticket is sent, apply the bot's existing
 * strategy limits to its worst-case opening notional and concurrent exposure.
 */
async function checkLiveTicketRisk(
  botId: number,
  creds: SchwabCredentials,
  account: BotTradingAccount,
  ticket: OrderTicket,
): Promise<void> {
  if (!account.schwabAccountHash) throw new Error("Live trading is selected, but no Schwab account is available.");
  const [bot] = await db.select({ permissions: botsTable.permissions }).from(botsTable).where(eq(botsTable.id, botId));
  if (!bot?.permissions.includes("trading_execute")) {
    throw new Error("Live orders require the trading_execute permission.");
  }
  const strategies = await db.select().from(botTradeStrategiesTable)
    .where(and(eq(botTradeStrategiesTable.botId, botId), eq(botTradeStrategiesTable.enabled, true)));
  if (!strategies.length) throw new Error("Live orders require at least one enabled strategy with configured risk limits.");
  if (strategies.some(strategy => strategy.killSwitch)) throw new Error("Kill switch is active — live orders are blocked.");

  const limits = {
    maxPositionSize: Math.min(...strategies.map(strategy => strategy.maxPositionSize)),
    maxDailyLoss: Math.min(...strategies.map(strategy => strategy.maxDailyLoss)),
    maxDailyLossPercent: Math.min(...strategies.map(strategy => strategy.maxDailyLossPercent)),
    maxConcurrentTrades: Math.min(...strategies.map(strategy => strategy.maxConcurrentTrades)),
  };
  if (Object.values(limits).some(value => !Number.isFinite(value) || value < 0)) {
    throw new Error("Live order risk limits are invalid. Review the bot's strategy risk settings.");
  }

  const priceFor = async (symbol: string) => {
    const quotes = await getQuotes(botId, creds.appKey, creds.appSecret, [symbol]);
    const price = quotes[symbol]?.lastPrice;
    if (!price || !Number.isFinite(price)) throw new Error(`Live order blocked: no current quote is available for ${symbol}.`);
    return price;
  };
  const exposure = async (node: OrderTicket): Promise<{ notional: number; addsPosition: boolean }> => {
    if (node.kind === "oco") {
      const alternatives = await Promise.all(node.orders.map(exposure));
      return {
        notional: Math.max(0, ...alternatives.map(alternative => alternative.notional)),
        addsPosition: alternatives.some(alternative => alternative.addsPosition),
      };
    }
    if (node.kind === "trigger") {
      const [first, then] = await Promise.all([exposure(node.first), exposure(node.then)]);
      const addsPosition = first.addsPosition || then.addsPosition;
      const notional = addsPosition
        ? (first.addsPosition ? first.notional : 0) + (then.addsPosition ? then.notional : 0)
        : Math.max(first.notional, then.notional);
      return { notional, addsPosition };
    }
    if (node.side === "BUY_TO_COVER") return { notional: 0, addsPosition: false };
    const marketPrice = await priceFor(node.symbol);
    const limitPrice = node.limitPrice ?? 0;
    const stopPrice = node.stopPrice ?? 0;
    return {
      notional: node.quantity * Math.max(marketPrice, limitPrice, stopPrice),
      addsPosition: node.side === "BUY" || node.side === "SELL_SHORT",
    };
  };
  const orderExposure = await exposure(ticket);
  const orderNotional = orderExposure.notional;
  if (orderNotional > limits.maxPositionSize) {
    throw new Error(`Live order blocked: estimated opening exposure $${orderNotional.toFixed(2)} exceeds the configured $${limits.maxPositionSize.toFixed(2)} position limit.`);
  }

  if (orderExposure.addsPosition) {
    const dailyPnl = account.dailyPnl ?? 0;
    const equity = account.cachedEquity || 10_000_00;
    if (dailyPnl < 0) {
      const dailyLoss = Math.abs(dailyPnl) / 100;
      if (dailyLoss >= limits.maxDailyLoss) throw new Error("Live order blocked: the configured maximum daily loss has been reached.");
      if ((dailyLoss / (equity / 100)) * 100 >= limits.maxDailyLossPercent) {
        throw new Error("Live order blocked: the configured daily-loss percentage limit has been reached.");
      }
    }
    const [openTrades, workingOrders] = await Promise.all([
      db.select({ id: botTradeLogTable.id }).from(botTradeLogTable)
        .where(and(eq(botTradeLogTable.botId, botId), eq(botTradeLogTable.status, "open"))),
      db.select({ id: botOrdersTable.id }).from(botOrdersTable)
        .where(and(eq(botOrdersTable.botId, botId), eq(botOrdersTable.status, "WORKING"))),
    ]);
    if (openTrades.length + workingOrders.length >= limits.maxConcurrentTrades) {
      throw new Error(`Live order blocked: maximum concurrent trades (${limits.maxConcurrentTrades}) has been reached.`);
    }
    const recentOrders = await db.select({ id: botOrdersTable.id }).from(botOrdersTable)
      .where(and(
        eq(botOrdersTable.botId, botId),
        eq(botOrdersTable.isPaper, false),
        gte(botOrdersTable.createdAt, new Date(Date.now() - 24 * 60 * 60 * 1000)),
      ));
    const recentOrderCount = recentOrders.length;
    if (recentOrderCount >= limits.maxConcurrentTrades) {
      throw new Error(`Live order blocked: maximum live order count (${limits.maxConcurrentTrades}) has been reached.`);
    }
  }
}

/** Cancels every still-working part of a ticket. */
export async function cancelTicket(opts: {
  botId: number;
  creds: SchwabCredentials;
  account: BotTradingAccount;
  order: BotOrder;
  onMessage?: OnMessage;
}): Promise<BotOrder> {
  const { botId, creds, account, order, onMessage } = opts;
  if (order.status !== "WORKING") return order;

  if (!order.isPaper) {
    if (!order.brokerOrderId || !account.schwabAccountHash) throw new Error("This order has no Schwab order ID — cancel it in thinkorswim.");
    const tree = await getOrder(botId, creds.appKey, creds.appSecret, account.schwabAccountHash, order.brokerOrderId);
    const working = flattenOrders(tree).filter(o => WORKING_STATUSES.has(o.status));
    for (const o of working) {
      await cancelOrder(botId, creds.appKey, creds.appSecret, account.schwabAccountHash, o.orderId);
    }
    const after = await getOrder(botId, creds.appKey, creds.appSecret, account.schwabAccountHash, order.brokerOrderId).catch(() => tree);
    const status = overallStatus(after);
    const [row] = await db.update(botOrdersTable).set({
      status: status === "WORKING" ? "WORKING" : status === "FILLED" ? "FILLED" : "CANCELED",
      closedAt: status === "WORKING" ? null : new Date(),
    }).where(eq(botOrdersTable.id, order.id)).returning();
    await say(onMessage, `[ORDER_CANCELED] [LIVE] ${order.description}`);
    return row;
  }

  const state = (order.simState ?? initState(order.ticket as unknown as OrderTicket)) as unknown as NodeState;
  cancelState(state);
  const [row] = await db.update(botOrdersTable).set({
    status: "CANCELED", simState: state as unknown as Record<string, unknown>, closedAt: new Date(),
  }).where(eq(botOrdersTable.id, order.id)).returning();
  await say(onMessage, `[ORDER_CANCELED] [PAPER] ${order.description}`);
  return row;
}

// ── Per-cycle automation ────────────────────────────────────────────────────

async function trackWorkingOrders(botId: number, creds: SchwabCredentials, account: BotTradingAccount, onMessage: OnMessage): Promise<void> {
  const working = await db.select().from(botOrdersTable)
    .where(and(eq(botOrdersTable.botId, botId), eq(botOrdersTable.status, "WORKING")));
  if (working.length === 0) return;

  const paper = working.filter(o => o.isPaper);
  const quotes = await simQuotes(botId, creds,
    paper.flatMap(o => leaves(o.ticket as unknown as OrderTicket).map(l => l.symbol))).catch(() => ({}));

  for (const order of paper) {
    const ticket = order.ticket as unknown as OrderTicket;
    const state = (order.simState ?? initState(ticket)) as unknown as NodeState;
    const fills = stepTicket(ticket, state, quotes);
    const done = isDone(state);
    await db.update(botOrdersTable).set({
      simState: state as unknown as Record<string, unknown>,
      fills: [...order.fills, ...fills] as unknown as Array<Record<string, unknown>>,
      status: done ? state.status : "WORKING",
      closedAt: done ? new Date() : null,
    }).where(eq(botOrdersTable.id, order.id));
    for (const f of fills) await say(onMessage, `[ORDER_FILLED] [PAPER] ${fillText(f)} | ${order.description}`);
    if (done && state.status !== "FILLED") await say(onMessage, `[ORDER_${state.status}] [PAPER] ${order.description}`);
  }

  if (!account.schwabAccountHash) return;
  for (const order of working.filter(o => !o.isPaper && o.brokerOrderId)) {
    try {
      const tree = await getOrder(botId, creds.appKey, creds.appSecret, account.schwabAccountHash, order.brokerOrderId!);
      const flat = flattenOrders(tree);
      const known = new Set(order.fills.map(f => String(f.orderId)));
      const newFills = flat.filter(o => o.status === "FILLED" && !known.has(o.orderId));
      const status = overallStatus(tree);
      const done = status !== "WORKING";
      await db.update(botOrdersTable).set({
        fills: [...order.fills, ...newFills.map(f => ({
          orderId: f.orderId, symbol: f.symbol, side: f.instruction, quantity: f.filledQuantity || f.quantity,
          price: f.avgFillPrice, type: f.orderType, at: new Date().toISOString(),
        }))],
        status, closedAt: done ? new Date() : null,
      }).where(eq(botOrdersTable.id, order.id));
      for (const f of newFills) {
        await say(onMessage, `[ORDER_FILLED] [LIVE] ${fillText({ side: f.instruction, quantity: f.filledQuantity || f.quantity, symbol: f.symbol, price: f.avgFillPrice })} | ${order.description}`);
      }
      if (done && status !== "FILLED") await say(onMessage, `[ORDER_${status}] [LIVE] ${order.description}`);
    } catch (err) {
      console.warn(`[OrderAutomation Bot ${botId}] status check failed for order ${order.id}:`, err);
    }
  }
}

async function runConditionalOrders(
  botId: number, creds: SchwabCredentials, account: BotTradingAccount, onMessage: OnMessage,
  candlesFor: (symbol: string) => Promise<SchwabCandle[]>,
): Promise<void> {
  const pending = await db.select().from(botConditionalOrdersTable)
    .where(and(eq(botConditionalOrdersTable.botId, botId), eq(botConditionalOrdersTable.status, "PENDING")));
  const now = new Date();

  for (const co of pending) {
    if (co.expiresAt && co.expiresAt <= now) {
      await db.update(botConditionalOrdersTable).set({ status: "EXPIRED" }).where(eq(botConditionalOrdersTable.id, co.id));
      await say(onMessage, `[CONDITIONAL_EXPIRED] ${co.symbol} conditional order #${co.id}`);
      continue;
    }
    const ticketParse = parseOrderTicket(co.ticket);
    const cond = parseCondition(co.condition);
    if (!ticketParse.ok || !cond.ok) {
      await db.update(botConditionalOrdersTable).set({ status: "FAILED", lastResult: !ticketParse.ok ? ticketParse.error : (cond as { error: string }).error })
        .where(eq(botConditionalOrdersTable.id, co.id));
      continue;
    }
    // Extended-hours tickets may fire outside regular hours; others wait for the open.
    const extended = leaves(ticketParse.ticket).some(l => l.session && l.session !== "NORMAL");
    if (!isMarketOpen() && !extended) continue;

    let candles: SchwabCandle[];
    try { candles = await candlesFor(co.symbol); } catch { continue; }
    const { passed, results } = evaluateGroup(cond.condition, candles);
    const lastResult = results.map(r => `${r.passed ? "✓" : "✗"} ${r.description}`).join("; ");

    if (!passed) {
      await db.update(botConditionalOrdersTable).set({ lastCheckedAt: now, lastResult }).where(eq(botConditionalOrdersTable.id, co.id));
      continue;
    }
    // Claim it first so a slow submit can't fire it twice.
    const claimed = await db.update(botConditionalOrdersTable)
      .set({ status: "TRIGGERED", triggeredAt: now, lastCheckedAt: now, lastResult })
      .where(and(eq(botConditionalOrdersTable.id, co.id), eq(botConditionalOrdersTable.status, "PENDING")))
      .returning();
    if (claimed.length === 0) continue;

    await say(onMessage, `[CONDITIONAL_TRIGGERED] ${co.symbol}: ${lastResult}`);
    try {
      const order = await submitTicket({ botId, creds, account, ticket: ticketParse.ticket, source: "conditional", onMessage });
      await db.update(botConditionalOrdersTable).set({ orderId: order.id }).where(eq(botConditionalOrdersTable.id, co.id));
    } catch (err) {
      await db.update(botConditionalOrdersTable).set({ status: "FAILED", lastResult: `${lastResult} | submit failed: ${String(err)}` })
        .where(eq(botConditionalOrdersTable.id, co.id));
      await say(onMessage, `[TRADE_ERROR] Conditional order #${co.id} triggered but couldn't be placed: ${err}`);
    }
  }
}

async function runAlerts(
  botId: number, onMessage: OnMessage, candlesFor: (symbol: string) => Promise<SchwabCandle[]>,
): Promise<void> {
  if (!isMarketOpen()) return;
  const alerts = await db.select().from(botTradeAlertsTable)
    .where(and(eq(botTradeAlertsTable.botId, botId), inArray(botTradeAlertsTable.status, ["ACTIVE", "TRIGGERED"])));
  const now = Date.now();

  for (const a of alerts) {
    if (a.status === "TRIGGERED") {
      // Repeating alerts re-arm after their cooldown.
      if (a.repeat !== "always") continue;
      if (a.lastTriggeredAt && now - a.lastTriggeredAt.getTime() < a.cooldownMinutes * 60_000) continue;
    }
    const cond = parseCondition(a.condition);
    if (!cond.ok) { await db.update(botTradeAlertsTable).set({ status: "DISABLED" }).where(eq(botTradeAlertsTable.id, a.id)); continue; }
    let candles: SchwabCandle[];
    try { candles = await candlesFor(a.symbol); } catch { continue; }
    const { passed, results } = evaluateGroup(cond.condition, candles);
    if (!passed) continue;

    await db.update(botTradeAlertsTable).set({
      status: "TRIGGERED", lastTriggeredAt: new Date(now), triggerCount: a.triggerCount + 1,
    }).where(eq(botTradeAlertsTable.id, a.id));
    const last = candles[candles.length - 1]?.close;
    await say(onMessage, `[ALERT] ${a.symbol}${last !== undefined ? ` $${last.toFixed(2)}` : ""}: ${a.message || results.map(r => r.description).join(" & ")}`);
  }
}

/** Called once per trading scan. Never throws — failures are logged per item. */
export async function runOrderAutomation(botId: number, creds: SchwabCredentials, account: BotTradingAccount, onMessage: OnMessage): Promise<void> {
  const candleCache = new Map<string, Promise<SchwabCandle[]>>();
  const candlesFor = (symbol: string) => {
    if (!candleCache.has(symbol)) {
      candleCache.set(symbol, getPriceHistory(botId, creds.appKey, creds.appSecret, symbol, "day", 1, "minute", 5));
    }
    return candleCache.get(symbol)!;
  };
  for (const [name, step] of [
    ["orders", () => trackWorkingOrders(botId, creds, account, onMessage)],
    ["conditional orders", () => runConditionalOrders(botId, creds, account, onMessage, candlesFor)],
    ["alerts", () => runAlerts(botId, onMessage, candlesFor)],
  ] as const) {
    try { await step(); } catch (err) { console.error(`[OrderAutomation Bot ${botId}] ${name} failed:`, err); }
  }
}

// ── Broker-side protection for bot entries ("both" stops) ───────────────────

/**
 * Live bot entry with a take-profit + stop (or trailing stop) attached at
 * Schwab as an OCO — they work even if salaryman is down. Returns the entry's
 * Schwab order ID ("" if it couldn't be found).
 */
export async function placeProtectedEntry(opts: {
  botId: number; creds: SchwabCredentials; accountHash: string;
  symbol: string; quantity: number; referencePrice: number;
  stopLossPercent: number; trailingStopPercent: number; takeProfitPercent: number;
  /** Exact exit prices (day trader plans); win over the percentages. */
  stopPrice?: number; targetPrice?: number;
}): Promise<string> {
  const ticket = buildBracket({
    symbol: opts.symbol, quantity: opts.quantity, side: "BUY", entryType: "MARKET",
    referencePrice: opts.referencePrice, stopLossPercent: opts.stopLossPercent,
    trailingStopPercent: opts.trailingStopPercent, takeProfitPercent: opts.takeProfitPercent,
    stopPrice: opts.stopPrice, targetPrice: opts.targetPrice,
  });
  const placedAt = Date.now();
  const res = await placeRawOrder(opts.botId, opts.creds.appKey, opts.creds.appSecret, opts.accountHash, toSchwabOrder(ticket));
  if (res.orderId) return res.orderId;
  const recent = await getRecentOrdersRaw(opts.botId, opts.creds.appKey, opts.creds.appSecret, opts.accountHash, 10 * 60_000).catch(() => []);
  return matchRecentOrder(recent, opts.symbol, "BUY", opts.quantity, placedAt) ?? "";
}

export async function getBracketState(botId: number, creds: SchwabCredentials, accountHash: string, orderId: string): Promise<BracketSummary> {
  return summarizeBracket(await getOrder(botId, creds.appKey, creds.appSecret, accountHash, orderId));
}

/**
 * Cancels the broker-side exits so the bot can close the position itself.
 * Returns the state afterwards — if an exit filled in the meantime,
 * `exitFilled` is set and the bot must NOT send its own sell.
 */
export async function releaseBracketExits(botId: number, creds: SchwabCredentials, accountHash: string, orderId: string): Promise<BracketSummary> {
  const before = await getBracketState(botId, creds, accountHash, orderId);
  if (before.exitFilled) return before;
  for (const id of before.workingExitIds) {
    await cancelOrder(botId, creds.appKey, creds.appSecret, accountHash, id);
  }
  return getBracketState(botId, creds, accountHash, orderId);
}
