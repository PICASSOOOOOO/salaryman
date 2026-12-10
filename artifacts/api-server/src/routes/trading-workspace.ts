// Read endpoints for THE FIELD (the trading workspace UI). Nothing here places orders.
//
//   GET  /bots/:id/trading/workspace/summary              account, risk usage, P&L curve, counts, activity
//   GET  /bots/:id/trading/workspace/quotes?symbols=A,B   watchlist quotes
//   GET  /bots/:id/trading/workspace/candles?symbol=X&range=intraday|daily
//   GET  /bots/:id/trading/workspace/day-trader           dry run of the Day Trader pipeline per symbol
//   POST /bots/:id/trading/workspace/evaluate             { symbol, condition } → which rules pass right now

import { Router } from "express";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import {
  db, botTradeLogTable, botTradeStrategiesTable, botOrdersTable, botConditionalOrdersTable, botTradeAlertsTable,
} from "@workspace/db";
import { getQuotes, getPriceHistory, isMarketOpen, type SchwabCandle } from "../lib/schwab-api";
import { getQuotesWithFallback, getCandlesWithFallback } from "../lib/market-data";
import { evaluateGroup } from "../lib/custom-strategy";
import { parseCondition } from "../lib/order-automation";
import {
  DAY_TRADER_STRATEGY_TYPE, parseDayTraderConfig, checkEntry, dailySetups, nyTime, DAY_TRADER_DEFAULTS,
} from "../lib/day-trader";
import { previewDayTrader, type DayTraderPreview } from "../lib/day-trader-preview";
import { requireAuth, userIdOf, ownedBot, loadSchwab } from "./trading-orders";

const router = Router();
const SYMBOL = /^[A-Z0-9.\/^-]{1,12}$/;

function symbolsParam(v: unknown, max = 25): string[] {
  return [...new Set(String(v ?? "").split(",").map(s => s.trim().toUpperCase()).filter(s => SYMBOL.test(s)))].slice(0, max);
}

async function schwabFor(botId: number) {
  const s = await loadSchwab(botId);
  return typeof s === "string" ? null : s;
}

// ── Summary ─────────────────────────────────────────────────────────────────

router.get("/bots/:id/trading/workspace/summary", requireAuth, async (req, res) => {
  try {
    const bot = await ownedBot(req, res, true); if (!bot) return;
    const schwab = await schwabFor(bot.id);
    const userId = userIdOf(req);

    const [strategies, trades, working, pendingCo, activeAlerts, recentOrders, recentCo, recentAlerts] = await Promise.all([
      db.select().from(botTradeStrategiesTable).where(eq(botTradeStrategiesTable.botId, bot.id)),
      db.select().from(botTradeLogTable).where(eq(botTradeLogTable.botId, bot.id)).orderBy(desc(botTradeLogTable.createdAt)).limit(500),
      db.select({ id: botOrdersTable.id }).from(botOrdersTable).where(and(eq(botOrdersTable.botId, bot.id), eq(botOrdersTable.status, "WORKING"))),
      db.select({ id: botConditionalOrdersTable.id }).from(botConditionalOrdersTable).where(and(eq(botConditionalOrdersTable.botId, bot.id), eq(botConditionalOrdersTable.status, "PENDING"))),
      db.select({ id: botTradeAlertsTable.id }).from(botTradeAlertsTable).where(and(eq(botTradeAlertsTable.botId, bot.id), inArray(botTradeAlertsTable.status, ["ACTIVE", "TRIGGERED"]))),
      db.select().from(botOrdersTable).where(eq(botOrdersTable.botId, bot.id)).orderBy(desc(botOrdersTable.updatedAt)).limit(15),
      db.select().from(botConditionalOrdersTable).where(and(eq(botConditionalOrdersTable.botId, bot.id), gte(botConditionalOrdersTable.createdAt, new Date(Date.now() - 7 * 86400_000)))).orderBy(desc(botConditionalOrdersTable.createdAt)).limit(15),
      db.select().from(botTradeAlertsTable).where(eq(botTradeAlertsTable.botId, bot.id)).orderBy(desc(botTradeAlertsTable.lastTriggeredAt)).limit(15),
    ]);

    const today = nyTime(new Date()).date;
    const open = trades.filter(t => t.status === "open");
    const closed = trades.filter(t => t.status === "closed" && t.closedAt).sort((a, b) => a.closedAt!.getTime() - b.closedAt!.getTime());

    // Unrealized P&L on open equity trades.
    const openSymbols = [...new Set(open.filter(t => t.assetType !== "OPTION").map(t => t.symbol))];
    let quotes: Record<string, { lastPrice: number }> = {};
    if (openSymbols.length) {
      const native = schwab ? (syms: string[]) => getQuotes(bot.id, schwab.creds.appKey, schwab.creds.appSecret, syms) : undefined;
      quotes = (await getQuotesWithFallback(userId, openSymbols, native).catch(() => ({ quotes: {} }))).quotes;
    }
    const openPositions = open.map(t => {
      const last = quotes[t.symbol]?.lastPrice;
      const sig = (t.signal ?? {}) as Record<string, unknown>;
      const dir = t.side === "BUY" ? 1 : -1;
      return {
        id: t.id, symbol: t.symbol, side: t.side, quantity: t.quantity, strategyType: t.strategyType, assetType: t.assetType,
        entryPrice: t.entryPrice / 100, lastPrice: last ?? null, isPaper: t.isPaper, openedAt: t.createdAt,
        unrealizedPnl: last !== undefined && t.assetType !== "OPTION" ? Math.round(dir * (last - t.entryPrice / 100) * t.quantity * 100) / 100 : null,
        stopPrice: typeof sig.stopPrice === "number" ? sig.stopPrice : null,
        targetPrice: typeof sig.targetPrice === "number" ? sig.targetPrice : null,
        brokerProtected: sig._brokerProtection === true,
      };
    });

    let cum = 0;
    const equityCurve = closed.map(t => { cum += (t.pnl ?? 0) / 100; return { at: t.closedAt, pnl: (t.pnl ?? 0) / 100, cumulative: Math.round(cum * 100) / 100, symbol: t.symbol }; });
    const todayClosed = closed.filter(t => nyTime(t.closedAt!).date === today);
    const wins = closed.filter(t => (t.pnl ?? 0) > 0);
    const losses = closed.filter(t => (t.pnl ?? 0) < 0);
    const byStrategy: Record<string, { trades: number; pnl: number; wins: number }> = {};
    for (const t of closed) {
      const s = (byStrategy[t.strategyType] ??= { trades: 0, pnl: 0, wins: 0 });
      s.trades++; s.pnl = Math.round((s.pnl + (t.pnl ?? 0) / 100) * 100) / 100; if ((t.pnl ?? 0) > 0) s.wins++;
    }

    type Ev = { at: Date; kind: string; text: string; tone: "good" | "bad" | "info" | "warn" };
    const events: Ev[] = [];
    for (const t of trades.slice(0, 25)) {
      events.push({ at: t.createdAt, kind: "entry", tone: "info", text: `${t.isPaper ? "Paper" : "Live"} ${t.side} ${t.quantity} ${t.symbol} @ $${(t.entryPrice / 100).toFixed(2)} · ${t.strategyType}` });
      if (t.closedAt && t.pnl !== null) events.push({ at: t.closedAt, kind: "exit", tone: t.pnl >= 0 ? "good" : "bad", text: `Closed ${t.symbol} ${t.pnl >= 0 ? "+" : "−"}$${Math.abs(t.pnl / 100).toFixed(2)}` });
    }
    for (const o of recentOrders) events.push({ at: o.updatedAt, kind: "order", tone: o.status === "FILLED" ? "good" : o.status === "WORKING" ? "info" : "warn", text: `${o.status} · ${o.description}` });
    for (const c of recentCo) if (c.triggeredAt) events.push({ at: c.triggeredAt, kind: "conditional", tone: c.status === "FAILED" ? "bad" : "good", text: `Conditional #${c.id} ${c.symbol} ${c.status.toLowerCase()}` });
    for (const a of recentAlerts) if (a.lastTriggeredAt) events.push({ at: a.lastTriggeredAt, kind: "alert", tone: "warn", text: `Alert ${a.symbol}: ${a.message || "condition met"}` });
    events.sort((a, b) => b.at.getTime() - a.at.getTime());

    res.json({
      account: schwab ? {
        isPaperMode: schwab.account.isPaperMode, cachedBalance: schwab.account.cachedBalance, cachedEquity: schwab.account.cachedEquity,
        dailyPnl: schwab.account.dailyPnl, lastSyncAt: schwab.account.lastSyncAt, connected: true,
      } : { connected: false },
      marketOpen: isMarketOpen(),
      killSwitch: strategies.some(s => s.killSwitch),
      strategies: strategies.map(s => ({ id: s.id, strategyType: s.strategyType, enabled: s.enabled, killSwitch: s.killSwitch })),
      counts: { workingOrders: working.length, pendingConditional: pendingCo.length, activeAlerts: activeAlerts.length, openPositions: open.length },
      pnl: {
        today: Math.round(todayClosed.reduce((s, t) => s + (t.pnl ?? 0), 0)) / 100,
        unrealized: Math.round(openPositions.reduce((s, p) => s + (p.unrealizedPnl ?? 0), 0) * 100) / 100,
        total: Math.round(closed.reduce((s, t) => s + (t.pnl ?? 0), 0)) / 100,
        winRate: closed.length ? Math.round((wins.length / closed.length) * 1000) / 10 : null,
        avgWin: wins.length ? Math.round(wins.reduce((s, t) => s + (t.pnl ?? 0), 0) / wins.length) / 100 : null,
        avgLoss: losses.length ? Math.round(losses.reduce((s, t) => s + (t.pnl ?? 0), 0) / losses.length) / 100 : null,
        closedTrades: closed.length,
        byStrategy,
      },
      openPositions,
      equityCurve: equityCurve.slice(-300),
      activity: events.slice(0, 40),
    });
  } catch (err) {
    console.error("Error building workspace summary:", err);
    res.status(500).json({ error: "Failed to load workspace" });
  }
});

// ── Market data ─────────────────────────────────────────────────────────────

router.get("/bots/:id/trading/workspace/quotes", requireAuth, async (req, res) => {
  try {
    const bot = await ownedBot(req, res, true); if (!bot) return;
    const symbols = symbolsParam(req.query.symbols);
    if (!symbols.length) { res.json({ quotes: {}, source: "none" }); return; }
    const schwab = await schwabFor(bot.id);
    const native = schwab ? (syms: string[]) => getQuotes(bot.id, schwab.creds.appKey, schwab.creds.appSecret, syms) : undefined;
    const r = await getQuotesWithFallback(userIdOf(req), symbols, native);
    res.json(r);
  } catch (err) {
    console.error("Error fetching workspace quotes:", err);
    res.status(500).json({ error: "Failed to fetch quotes" });
  }
});

router.get("/bots/:id/trading/workspace/candles", requireAuth, async (req, res) => {
  try {
    const bot = await ownedBot(req, res, true); if (!bot) return;
    const [symbol] = symbolsParam(req.query.symbol, 1);
    if (!symbol) { res.status(400).json({ error: "symbol is required" }); return; }
    const range = req.query.range === "daily" ? "daily" : "intraday";
    const schwab = await schwabFor(bot.id);
    const native = schwab
      ? (sym: string) => range === "daily"
        ? getPriceHistory(bot.id, schwab.creds.appKey, schwab.creds.appSecret, sym, "month", 6, "daily", 1)
        : getPriceHistory(bot.id, schwab.creds.appKey, schwab.creds.appSecret, sym, "day", 1, "minute", 5)
      : undefined;
    // Intraday bars only come from Schwab; the fallback providers return daily history.
    const { candles, source } = range === "intraday" && native
      ? { candles: await native(symbol), source: "broker" as const }
      : await getCandlesWithFallback(userIdOf(req), symbol, native);

    let openingRange: { high: number; low: number } | null = null;
    let setups: string[] = [];
    if (range === "intraday" && source === "broker") {
      const e = checkEntry(candles, new Date(), { ...DAY_TRADER_DEFAULTS });
      if ("or" in e && e.or) openingRange = { high: e.or.high, low: e.or.low };
    }
    if (range === "daily") setups = dailySetups(candles.map(c => c.close));
    res.json({ symbol, range, source, candles: candles.slice(-400), openingRange, setups });
  } catch (err) {
    console.error("Error fetching workspace candles:", err);
    res.status(500).json({ error: "Failed to fetch chart data" });
  }
});

// ── Day Trader dry run ──────────────────────────────────────────────────────

const previewCache = new Map<string, { at: number; body: unknown }>();

router.get("/bots/:id/trading/workspace/day-trader", requireAuth, async (req, res) => {
  try {
    const bot = await ownedBot(req, res, true); if (!bot) return;
    const [strategy] = await db.select().from(botTradeStrategiesTable)
      .where(and(eq(botTradeStrategiesTable.botId, bot.id), eq(botTradeStrategiesTable.strategyType, DAY_TRADER_STRATEGY_TYPE)));
    if (!strategy) { res.json({ configured: false, defaults: DAY_TRADER_DEFAULTS }); return; }
    const parsed = parseDayTraderConfig(strategy.parameters);
    if (!parsed.ok) { res.json({ configured: true, strategy, error: parsed.error }); return; }

    const key = `${bot.id}:${strategy.id}:${JSON.stringify(strategy.parameters)}`;
    const hit = previewCache.get(key);
    if (hit && Date.now() - hit.at < 30_000) { res.json(hit.body); return; }

    const cfg = parsed.config;
    const schwab = await schwabFor(bot.id);
    const now = new Date();
    const today = nyTime(now).date;
    const todayRows = await db.select().from(botTradeLogTable).where(and(
      eq(botTradeLogTable.botId, bot.id), eq(botTradeLogTable.strategyType, DAY_TRADER_STRATEGY_TYPE),
      gte(botTradeLogTable.createdAt, new Date(now.getTime() - 26 * 3600_000)),
    ));
    const todayEntries = todayRows.filter(r => nyTime(r.createdAt).date === today)
      .map(r => ({ symbol: r.symbol, maxLossUsd: Number((r.signal as Record<string, unknown>)?.maxLossUsd ?? 0) }));

    const candles: Record<string, SchwabCandle[] | undefined> = {};
    const quotes: Record<string, number | undefined> = {};
    const setupHits: Record<string, string[] | undefined> = {};
    if (schwab) {
      const q = await getQuotes(bot.id, schwab.creds.appKey, schwab.creds.appSecret, cfg.watchlist).catch(() => ({} as Record<string, { lastPrice: number }>));
      for (const s of cfg.watchlist) quotes[s] = q[s]?.lastPrice;
      await Promise.all(cfg.watchlist.map(async s => {
        candles[s] = await getPriceHistory(bot.id, schwab.creds.appKey, schwab.creds.appSecret, s, "day", 1, "minute", 5).catch(() => undefined);
        if (cfg.requireDailySetup.length) {
          const d = await getPriceHistory(bot.id, schwab.creds.appKey, schwab.creds.appSecret, s, "month", 2, "daily", 1).catch(() => undefined);
          if (d) setupHits[s] = dailySetups(d.filter(c => nyTime(new Date(c.datetime)).date !== today).map(c => c.close));
        }
      }));
    }
    const cashUsd = schwab?.account.cachedBalance != null ? schwab.account.cachedBalance / 100 : undefined;
    const preview: DayTraderPreview = previewDayTrader({
      cfg, now, candles, quotes, setupHits, budgetUsd: cfg.budget ?? cashUsd ?? null, cashUsd, todayEntries,
    });
    const body = {
      configured: true, schwabConnected: !!schwab,
      strategy: { id: strategy.id, enabled: strategy.enabled, killSwitch: strategy.killSwitch },
      config: cfg, preview, checkedAt: now,
    };
    previewCache.set(key, { at: Date.now(), body });
    if (previewCache.size > 500) previewCache.clear();
    res.json(body);
  } catch (err) {
    console.error("Error building day-trader preview:", err);
    res.status(500).json({ error: "Failed to load the day trader" });
  }
});

// ── Rule tester ─────────────────────────────────────────────────────────────

router.post("/bots/:id/trading/workspace/evaluate", requireAuth, async (req, res) => {
  try {
    const bot = await ownedBot(req, res, true); if (!bot) return;
    const [symbol] = symbolsParam(req.body?.symbol, 1);
    if (!symbol) { res.status(400).json({ error: "symbol is required" }); return; }
    const cond = parseCondition(req.body?.condition);
    if (!cond.ok) { res.status(400).json({ error: cond.error }); return; }
    const schwab = await schwabFor(bot.id);
    const native = schwab ? (s: string) => getPriceHistory(bot.id, schwab.creds.appKey, schwab.creds.appSecret, s, "day", 1, "minute", 5) : undefined;
    const { candles, source } = native
      ? { candles: await native(symbol), source: "broker" as const }
      : await getCandlesWithFallback(userIdOf(req), symbol);
    const r = evaluateGroup(cond.condition, candles);
    res.json({ symbol, source, passed: r.passed, results: r.results, bars: candles.length });
  } catch (err) {
    console.error("Error evaluating rules:", err);
    res.status(500).json({ error: "Failed to test the rules" });
  }
});

export default router;
