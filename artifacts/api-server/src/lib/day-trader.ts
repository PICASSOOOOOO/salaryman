// Day Trader engine — an opening-range-breakout pipeline for salaryman bots:
//   scanner setups → entry trigger → exit plan → budget sizing → risk gate.
//
// The rules are ported from day-trader-skill by Jake Schincariol
// (https://github.com/Jakeschincariol/day-trader-skill, MIT License,
// Copyright (c) 2026 Jake Schincariol — full text in docs/trading/THIRD_PARTY_LICENSES.md)
// and adapted to salaryman's Schwab order engine. Long-only, US stocks.
//
// Pure module: no DB, no network. All times are America/New_York.

import type { SchwabCandle } from "./schwab-api";

export const DAY_TRADER_STRATEGY_TYPE = "day_trader";

// ── Config ──────────────────────────────────────────────────────────────────

export interface DayTraderConfig {
  watchlist: string[];
  /** "orb" = opening-range breakout; "level" = close above a price you give per symbol. */
  setup: "orb" | "level";
  levels: Record<string, number>;
  orMinutes: number;
  barMinutes: 5;
  /** Trigger bar volume must be ≥ this × the opening-range bars' average volume. 0 = off. */
  minVolumeX: number;
  /** or-mid | or-low | pct:X | atr:K */
  stop: string;
  /** Target in R (multiples of the risk). */
  targetR: number;
  /** Dollars this bot may trade with. Defaults to the account's cash balance when omitted. */
  budget?: number;
  cashBufferPct: number;
  maxPositionPct: number;
  maxOrderUsd: number;
  minOrderUsd: number;
  maxLossPerTradeUsd: number;
  maxDailyLossUsd: number;
  maxTradesPerDay: number;
  maxOrdersPerDay: number;
  minRewardRisk: number;
  noEntriesBefore: string | null;
  noEntriesAfter: string | null;
  flatBy: string;
  blocked: string[];
  /** Only take a symbol if its daily chart shows one of these setups (empty = any). */
  requireDailySetup: DailySetup[];
}

export const DAY_TRADER_DEFAULTS: Omit<DayTraderConfig, "watchlist"> = {
  setup: "orb",
  levels: {},
  orMinutes: 15,
  barMinutes: 5,
  minVolumeX: 0,
  stop: "or-mid",
  targetR: 2,
  cashBufferPct: 10,
  maxPositionPct: 75,
  maxOrderUsd: 4000,
  minOrderUsd: 5,
  maxLossPerTradeUsd: 50,
  maxDailyLossUsd: 150,
  maxTradesPerDay: 3,
  maxOrdersPerDay: 10,
  minRewardRisk: 1,
  noEntriesBefore: "09:45",
  noEntriesAfter: "15:30",
  flatBy: "15:55",
  blocked: [],
  requireDailySetup: [],
};

const HHMM = /^([01]?\d|2[0-3]):([0-5]\d)$/;
const TICKER = /^[A-Z]{1,5}([.\-][A-Z]{1,2})?$/;
export const DAILY_SETUPS = ["breakout_20d", "bull_flag", "reclaim_ma20", "oversold", "oversold_bounce"] as const;
export type DailySetup = (typeof DAILY_SETUPS)[number];

export type ConfigParse = { ok: true; config: DayTraderConfig } | { ok: false; error: string };

export function parseDayTraderConfig(raw: unknown): ConfigParse {
  const p = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const c: DayTraderConfig = { ...DAY_TRADER_DEFAULTS, watchlist: [], levels: {}, blocked: [], requireDailySetup: [] };

  const wl = Array.isArray(p.watchlist) ? p.watchlist : [];
  c.watchlist = [...new Set(wl.map(s => String(s).trim().toUpperCase()).filter(Boolean))];
  if (c.watchlist.length === 0) return { ok: false, error: "watchlist needs at least one symbol" };
  if (c.watchlist.length > 25) return { ok: false, error: "watchlist can have at most 25 symbols" };
  const badSym = c.watchlist.find(s => !TICKER.test(s));
  if (badSym) return { ok: false, error: `"${badSym}" isn't a US stock ticker` };

  if (p.setup !== undefined) {
    if (p.setup !== "orb" && p.setup !== "level") return { ok: false, error: 'setup must be "orb" or "level"' };
    c.setup = p.setup;
  }
  if (p.levels !== undefined) {
    if (!p.levels || typeof p.levels !== "object") return { ok: false, error: "levels must be { SYMBOL: price }" };
    for (const [k, v] of Object.entries(p.levels as Record<string, unknown>)) {
      const n = Number(v);
      if (!(n > 0)) return { ok: false, error: `levels.${k} must be a price above 0` };
      c.levels[k.toUpperCase()] = n;
    }
  }
  if (c.setup === "level") {
    const missing = c.watchlist.find(s => !(s in c.levels));
    if (missing) return { ok: false, error: `setup "level" needs a level for ${missing}` };
    if (p.stop === undefined || String(p.stop).startsWith("or-")) {
      return { ok: false, error: 'a "level" setup has no opening range: set stop to "pct:X" or "atr:K"' };
    }
  }

  const num = (k: keyof DayTraderConfig, min: number, max: number, int = false): string | null => {
    if (p[k] === undefined) return null;
    const n = Number(p[k]);
    if (!Number.isFinite(n) || n < min || n > max || (int && !Number.isInteger(n))) return `${k} must be ${int ? "a whole number " : ""}from ${min} to ${max}`;
    (c as unknown as Record<string, unknown>)[k] = n;
    return null;
  };
  for (const err of [
    num("orMinutes", 5, 60, true), num("minVolumeX", 0, 20), num("targetR", 0.5, 10),
    num("budget", 1, 10_000_000), num("cashBufferPct", 0, 90), num("maxPositionPct", 1, 100),
    num("maxOrderUsd", 1, 10_000_000), num("minOrderUsd", 0, 1_000_000), num("maxLossPerTradeUsd", 1, 1_000_000),
    num("maxDailyLossUsd", 1, 10_000_000), num("maxTradesPerDay", 1, 100, true), num("maxOrdersPerDay", 1, 500, true),
    num("minRewardRisk", 0, 20),
  ]) if (err) return { ok: false, error: err };
  if (c.orMinutes % 5 !== 0) return { ok: false, error: "orMinutes must be a multiple of 5 (5-minute bars)" };

  if (p.stop !== undefined) {
    const s = String(p.stop);
    const m = /^(or-mid|or-low|pct:(\d+(\.\d+)?)|atr:(\d+(\.\d+)?))$/.exec(s);
    if (!m) return { ok: false, error: 'stop must be "or-mid", "or-low", "pct:X" or "atr:K"' };
    if (m[2] && !(Number(m[2]) > 0 && Number(m[2]) < 50)) return { ok: false, error: "pct stop must be between 0 and 50" };
    if (m[4] && !(Number(m[4]) > 0 && Number(m[4]) <= 10)) return { ok: false, error: "atr multiple must be between 0 and 10" };
    c.stop = s;
  }
  for (const k of ["noEntriesBefore", "noEntriesAfter"] as const) {
    if (p[k] === null) c[k] = null;
    else if (p[k] !== undefined) { if (!HHMM.test(String(p[k]))) return { ok: false, error: `${k} must be HH:MM (New York time) or null` }; c[k] = String(p[k]); }
  }
  if (p.flatBy !== undefined) { if (!HHMM.test(String(p.flatBy))) return { ok: false, error: "flatBy must be HH:MM (New York time)" }; c.flatBy = String(p.flatBy); }
  if (Array.isArray(p.blocked)) c.blocked = p.blocked.map(s => String(s).trim().toUpperCase()).filter(Boolean);
  if (Array.isArray(p.requireDailySetup)) {
    for (const s of p.requireDailySetup) {
      if (!DAILY_SETUPS.includes(s as DailySetup)) return { ok: false, error: `requireDailySetup: unknown setup "${String(s)}" (use ${DAILY_SETUPS.join(", ")})` };
    }
    c.requireDailySetup = p.requireDailySetup as DailySetup[];
  }
  return { ok: true, config: c };
}

// ── NYSE calendar (New York time) ───────────────────────────────────────────

// Source: day-trader-skill trader-risk/check.py. Extend each year.
export const NYSE_HOLIDAYS: Record<string, string> = {
  "2026-01-01": "New Year's Day", "2026-01-19": "Martin Luther King, Jr. Day", "2026-02-16": "Washington's Birthday",
  "2026-04-03": "Good Friday", "2026-05-25": "Memorial Day", "2026-06-19": "Juneteenth", "2026-07-03": "Independence Day (observed)",
  "2026-09-07": "Labor Day", "2026-11-26": "Thanksgiving Day", "2026-12-25": "Christmas Day",
  "2027-01-01": "New Year's Day", "2027-01-18": "Martin Luther King, Jr. Day", "2027-02-15": "Washington's Birthday",
  "2027-03-26": "Good Friday", "2027-05-31": "Memorial Day", "2027-06-18": "Juneteenth (observed)", "2027-07-05": "Independence Day (observed)",
  "2027-09-06": "Labor Day", "2027-11-25": "Thanksgiving Day", "2027-12-24": "Christmas Day (observed)",
};
export const NYSE_EARLY_CLOSE: Record<string, string> = {
  "2026-11-27": "day after Thanksgiving", "2026-12-24": "Christmas Eve", "2027-11-26": "day after Thanksgiving",
};
const OPEN_MIN = 9 * 60 + 30;
const CLOSE_MIN = 16 * 60;
const EARLY_CLOSE_MIN = 13 * 60;

export interface NyTime { date: string; minutes: number; weekday: number }

export function nyTime(d: Date): NyTime {
  const parts: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hour12: false, weekday: "short",
  }).formatToParts(d)) parts[p.type] = p.value;
  const wd = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: (parts.hour === "24" ? 0 : Number(parts.hour)) * 60 + Number(parts.minute), weekday: wd };
}

export const toMin = (hhmm: string) => { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; };
export const fmtMin = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, "0")}`;

export interface SessionInfo {
  open: boolean;
  reason?: string;
  closeMin: number;
  earlyClose: boolean;
  /** No entries after this (minutes), shifted up on early-close days. Null = no limit. */
  entriesUntil: number | null;
  entriesFrom: number | null;
  flatBy: number;
}

/** The trading day's hours and this config's entry window. */
export function sessionInfo(now: Date, cfg: Pick<DayTraderConfig, "noEntriesBefore" | "noEntriesAfter" | "flatBy">): SessionInfo {
  const t = nyTime(now);
  const earlyClose = t.date in NYSE_EARLY_CLOSE;
  const closeMin = earlyClose ? EARLY_CLOSE_MIN : CLOSE_MIN;
  const shift = earlyClose ? CLOSE_MIN - EARLY_CLOSE_MIN : 0;
  const info: SessionInfo = {
    open: true, closeMin, earlyClose,
    entriesFrom: cfg.noEntriesBefore ? toMin(cfg.noEntriesBefore) : null,
    entriesUntil: cfg.noEntriesAfter ? toMin(cfg.noEntriesAfter) - shift : null,
    flatBy: Math.min(toMin(cfg.flatBy) - shift, closeMin - 1),
  };
  if (t.weekday === 0 || t.weekday === 6) return { ...info, open: false, reason: "weekend" };
  if (NYSE_HOLIDAYS[t.date]) return { ...info, open: false, reason: `NYSE holiday: ${NYSE_HOLIDAYS[t.date]}` };
  if (t.minutes < OPEN_MIN) return { ...info, open: false, reason: "not open yet" };
  if (t.minutes >= closeMin) return { ...info, open: false, reason: "market closed for the day" };
  return info;
}

/** Is a new entry allowed right now? */
export function entryWindowOpen(now: Date, s: SessionInfo): { ok: boolean; reason?: string } {
  if (!s.open) return { ok: false, reason: s.reason };
  const m = nyTime(now).minutes;
  if (s.entriesFrom !== null && m < s.entriesFrom) return { ok: false, reason: `no entries before ${fmtMin(s.entriesFrom)} ET` };
  if (s.entriesUntil !== null && m > s.entriesUntil) return { ok: false, reason: `no entries after ${fmtMin(s.entriesUntil)} ET${s.earlyClose ? " (early close today)" : ""}` };
  if (m >= s.flatBy) return { ok: false, reason: `past the flat-by time ${fmtMin(s.flatBy)} ET` };
  return { ok: true };
}

// ── Entry: opening range + trigger bar ─────────────────────────────────────

export interface OpeningRange { high: number; low: number; avgVolume: number; bars: number }

export type EntryResult =
  | { status: "triggered"; price: number; barStart: number; barClose: number; level: number; or?: OpeningRange; volumeX?: number }
  | { status: "waiting"; level: number; lastClose: number; or?: OpeningRange; reason: string }
  | { status: "forming" | "no_data" | "expired"; reason: string; or?: OpeningRange };

/** Today's regular-session bars (New York), oldest first, each with its start minute. */
export function sessionBars(candles: SchwabCandle[], now: Date, barMinutes = 5): Array<SchwabCandle & { startMin: number }> {
  const today = nyTime(now).date;
  return candles
    .map(c => ({ ...c, startMin: nyTime(new Date(c.datetime)).minutes, d: nyTime(new Date(c.datetime)).date }))
    .filter(c => c.d === today && c.startMin >= OPEN_MIN && c.startMin + barMinutes <= CLOSE_MIN)
    .sort((a, b) => a.datetime - b.datetime)
    .map(({ d: _d, ...c }) => c);
}

/**
 * The first completed bar after the opening range that CLOSES above the level.
 * A wick above is not a trigger; a close exactly at the level is not above it.
 */
export function checkEntry(
  candles: SchwabCandle[], now: Date, cfg: Pick<DayTraderConfig, "setup" | "orMinutes" | "minVolumeX" | "barMinutes">, level?: number,
): EntryResult {
  const bars = sessionBars(candles, now, cfg.barMinutes);
  const nowMin = nyTime(now).minutes;
  const closed = bars.filter(b => b.startMin + cfg.barMinutes <= nowMin);
  const orEnd = OPEN_MIN + cfg.orMinutes;
  const orBars = closed.filter(b => b.startMin < orEnd);
  const needed = cfg.orMinutes / cfg.barMinutes;

  let or: OpeningRange | undefined;
  if (cfg.setup === "orb") {
    if (nowMin < orEnd) return { status: "forming", reason: `opening range still forming until ${fmtMin(orEnd)} ET` };
    if (orBars.length < needed) return { status: "no_data", reason: `only ${orBars.length} of ${needed} opening-range bars` };
    or = {
      high: Math.max(...orBars.map(b => b.high)),
      low: Math.min(...orBars.map(b => b.low)),
      avgVolume: orBars.reduce((s, b) => s + b.volume, 0) / orBars.length,
      bars: orBars.length,
    };
    level = or.high;
  }
  if (level === undefined) return { status: "no_data", reason: "no level to beat" };

  const after = closed.filter(b => b.startMin >= (cfg.setup === "orb" ? orEnd : OPEN_MIN));
  for (const b of after) {
    if (b.close > level) {
      const volumeX = or && or.avgVolume > 0 ? b.volume / or.avgVolume : undefined;
      if (cfg.minVolumeX > 0 && volumeX !== undefined && volumeX < cfg.minVolumeX) continue;
      return { status: "triggered", price: b.close, barStart: b.startMin, barClose: b.startMin + cfg.barMinutes, level, or, volumeX };
    }
  }
  const last = closed[closed.length - 1];
  if (!last) return { status: "no_data", reason: "no completed bars yet", or };
  return { status: "waiting", level, lastClose: last.close, or, reason: `last close $${last.close.toFixed(2)} is $${(level - last.close).toFixed(2)} under $${level.toFixed(2)}` };
}

// ── Exit plan ───────────────────────────────────────────────────────────────

const floorCent = (x: number) => Math.floor(x * 100 + 1e-9) / 100;
const roundCent = (x: number) => Math.floor(x * 100 + 0.5 + 1e-9) / 100;

/** Average true range over up to `n` bars (fewer if that's all there is). */
export function atr(bars: SchwabCandle[], n = 14): number | null {
  if (bars.length < 2) return null;
  const trs: number[] = [];
  for (let i = 1; i < bars.length; i++) {
    const b = bars[i], p = bars[i - 1].close;
    trs.push(Math.max(b.high - b.low, Math.abs(b.high - p), Math.abs(b.low - p)));
  }
  const w = trs.slice(-n);
  return w.reduce((s, x) => s + x, 0) / w.length;
}

export interface ExitPlan { entry: number; stop: number; target: number; riskPerShare: number; rewardRisk: number; stopRule: string; flatBy: number }
export type PlanResult = { ok: true; plan: ExitPlan } | { ok: false; error: string };

/** Stop (rounded away from the entry) and target (entry + R × risk), set before entering. */
export function planExit(args: { entry: number; or?: OpeningRange; stop: string; targetR: number; flatBy: number; barsForAtr?: SchwabCandle[] }): PlanResult {
  const { entry, or } = args;
  let stopRaw: number;
  let rule: string;
  if (args.stop === "or-mid" || args.stop === "or-low") {
    if (!or) return { ok: false, error: "no opening range for an or- stop" };
    stopRaw = args.stop === "or-mid" ? (or.high + or.low) / 2 : or.low;
    rule = args.stop === "or-mid" ? "opening-range midpoint" : "opening-range low";
  } else if (args.stop.startsWith("pct:")) {
    const pct = Number(args.stop.slice(4));
    stopRaw = entry * (1 - pct / 100);
    rule = `${pct}% under the entry`;
  } else {
    const k = Number(args.stop.slice(4));
    const a = atr(args.barsForAtr ?? []);
    if (a === null) return { ok: false, error: "not enough bars for an ATR stop" };
    stopRaw = entry - k * a;
    rule = `${k} × ATR(14) ($${a.toFixed(2)})`;
  }
  const stop = floorCent(stopRaw);
  if (stop >= entry) return { ok: false, error: `stop $${stop.toFixed(2)} is at or above the entry $${entry.toFixed(2)}` };
  const risk = Math.round((entry - stop) * 100) / 100;
  if (risk < entry * 0.0005) return { ok: false, error: "stop is too tight (under 0.05% of the price) — normal spread would hit it" };
  const target = roundCent(entry + args.targetR * risk);
  if (target <= entry) return { ok: false, error: "target is not above the entry" };
  return { ok: true, plan: { entry, stop, target, riskPerShare: risk, rewardRisk: Math.round(((target - entry) / risk) * 100) / 100, stopRule: rule, flatBy: args.flatBy } };
}

// ── Budget sizing ───────────────────────────────────────────────────────────

export interface SizeResult {
  ok: boolean;
  shares: number;
  decidedBy?: "max loss" | "position cap" | "max order" | "cash";
  limits: Record<"max loss" | "position cap" | "max order" | "cash", number>;
  orderUsd: number;
  maxLossUsd: number;
  error?: string;
}

/** Whole shares: the smallest of max loss, position cap, max order and cash after the buffer. */
export function sizeTrade(plan: ExitPlan, cfg: DayTraderConfig, budgetUsd: number, cashUsd?: number): SizeResult {
  const e = plan.entry;
  const fl = (x: number) => Math.max(0, Math.floor(x + 1e-9));
  const spendable = budgetUsd * (1 - cfg.cashBufferPct / 100);
  const limits = {
    "max loss": fl(cfg.maxLossPerTradeUsd / plan.riskPerShare),
    "position cap": fl((budgetUsd * cfg.maxPositionPct / 100) / e),
    "max order": fl(cfg.maxOrderUsd / e),
    "cash": fl(Math.min(spendable, cashUsd ?? Infinity) / e),
  };
  const entries = Object.entries(limits) as Array<[keyof typeof limits, number]>;
  const [decidedBy, shares] = entries.reduce((a, b) => (b[1] < a[1] ? b : a));
  const orderUsd = Math.round(shares * e * 100) / 100;
  const maxLossUsd = Math.round(shares * plan.riskPerShare * 100) / 100;
  const base = { shares, decidedBy, limits, orderUsd, maxLossUsd };
  if (shares < 1) return { ...base, ok: false, error: `size rounds to 0 shares (${decidedBy} allows ${shares})` };
  if (orderUsd < cfg.minOrderUsd) return { ...base, ok: false, error: `order $${orderUsd} is under the $${cfg.minOrderUsd} minimum` };
  if (plan.rewardRisk < cfg.minRewardRisk) return { ...base, ok: false, error: `reward:risk ${plan.rewardRisk} is under ${cfg.minRewardRisk}` };
  return { ...base, ok: true };
}

// ── Risk gate (PASS / BLOCK) ────────────────────────────────────────────────

export interface RiskContext {
  now: Date;
  session: SessionInfo;
  budgetUsd: number;
  cashUsd?: number;
  /** Today's day_trader entries (any status) for this bot. */
  todayEntries: Array<{ symbol: string; maxLossUsd: number }>;
  todayOrders: number;
  /** A fresh price; risk is measured from the higher of this and the plan's entry. */
  freshPrice?: number;
}

export interface RiskVerdict { verdict: "PASS" | "BLOCK"; blocks: string[]; warnings: string[]; measuredEntry: number; maxLossUsd: number }

/** Every check runs; any failure is a BLOCK, final for that order. */
export function riskGate(symbol: string, plan: ExitPlan, shares: number, cfg: DayTraderConfig, ctx: RiskContext): RiskVerdict {
  const blocks: string[] = [];
  const warnings: string[] = [];
  const entry = Math.max(plan.entry, ctx.freshPrice ?? 0);
  if (ctx.freshPrice !== undefined && ctx.freshPrice > plan.entry) warnings.push(`price ran up to $${ctx.freshPrice.toFixed(2)} since the trigger; risk measured from there`);
  const riskPerShare = entry - plan.stop;
  const maxLossUsd = Math.round(shares * riskPerShare * 100) / 100;
  const orderUsd = shares * entry;

  if (!TICKER.test(symbol)) blocks.push("asset: not a US stock ticker");
  if (cfg.blocked.includes(symbol)) blocks.push(`blocked: ${symbol} is on your blocked list`);
  if (!Number.isInteger(shares) || shares < 1) blocks.push("format: whole shares only");
  if (orderUsd < cfg.minOrderUsd) blocks.push(`size: $${orderUsd.toFixed(2)} under the $${cfg.minOrderUsd} minimum`);
  if (orderUsd > cfg.maxOrderUsd) blocks.push(`size: $${orderUsd.toFixed(2)} over the $${cfg.maxOrderUsd} maximum`);
  if (orderUsd > ctx.budgetUsd * cfg.maxPositionPct / 100) blocks.push(`position: over ${cfg.maxPositionPct}% of the $${ctx.budgetUsd} budget`);
  const spendable = ctx.budgetUsd * (1 - cfg.cashBufferPct / 100);
  if (orderUsd > Math.min(spendable, ctx.cashUsd ?? Infinity)) blocks.push(`cash: would break the ${cfg.cashBufferPct}% cash buffer or need margin`);
  if (!(plan.stop > 0)) blocks.push("stop: a stop is required");
  if (riskPerShare <= 0) blocks.push(`stop: $${plan.stop} is not below the entry $${entry.toFixed(2)}`);
  if (maxLossUsd > cfg.maxLossPerTradeUsd + 1e-9) blocks.push(`loss: $${maxLossUsd.toFixed(2)} at the stop is over the $${cfg.maxLossPerTradeUsd} limit`);
  const rr = riskPerShare > 0 ? (plan.target - entry) / riskPerShare : 0;
  if (rr < cfg.minRewardRisk - 1e-9) blocks.push(`reward:risk ${rr.toFixed(2)} is under ${cfg.minRewardRisk}`);
  const dayLoss = ctx.todayEntries.reduce((s, t) => s + t.maxLossUsd, 0);
  if (dayLoss + maxLossUsd > cfg.maxDailyLossUsd + 1e-9) {
    blocks.push(`daily loss: today's max losses $${dayLoss.toFixed(2)} + $${maxLossUsd.toFixed(2)} would pass $${cfg.maxDailyLossUsd}`);
  }
  if (ctx.todayEntries.length >= cfg.maxTradesPerDay) blocks.push(`trades: ${cfg.maxTradesPerDay} entries already today`);
  if (ctx.todayOrders >= cfg.maxOrdersPerDay) blocks.push(`daily limit: ${cfg.maxOrdersPerDay} orders already today`);
  if (ctx.todayEntries.some(t => t.symbol === symbol)) blocks.push(`duplicate: ${symbol} already entered today`);
  const win = entryWindowOpen(ctx.now, ctx.session);
  if (!win.ok) blocks.push(`window: ${win.reason}`);
  if (ctx.session.earlyClose) warnings.push("early close today (1:00 PM ET)");

  return { verdict: blocks.length ? "BLOCK" : "PASS", blocks, warnings, measuredEntry: entry, maxLossUsd };
}

// ── Daily setups (from daily closes) ───────────────────────────────────────

export function rsiWilder(closes: number[], n = 14): number | null {
  if (closes.length < n + 1) return null;
  let g = 0, l = 0;
  for (let i = 1; i <= n; i++) { const d = closes[i] - closes[i - 1]; if (d > 0) g += d; else l -= d; }
  g /= n; l /= n;
  for (let i = n + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    g = (g * (n - 1) + Math.max(d, 0)) / n;
    l = (l * (n - 1) + Math.max(-d, 0)) / n;
  }
  if (l === 0) return g === 0 ? 50 : 100;
  return 100 - 100 / (1 + g / l);
}

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

/** Which daily setups the closes show (oldest first; the last close is the latest session). */
export function dailySetups(closes: number[]): DailySetup[] {
  const out: DailySetup[] = [];
  const n = closes.length;
  if (n < 2) return out;
  const last = closes[n - 1];
  if (n >= 21 && last > Math.max(...closes.slice(n - 21, n - 1))) out.push("breakout_20d");
  if (n >= 16) {
    const pole = closes.slice(n - 16, n - 5);
    const flag = closes.slice(n - 5);
    const up = (pole[pole.length - 1] - pole[0]) / pole[0];
    const range = (Math.max(...flag) - Math.min(...flag)) / Math.min(...flag);
    if (up > 0.10 && range <= 0.05) out.push("bull_flag");
  }
  if (n >= 21) {
    const prevMa = mean(closes.slice(n - 21, n - 1));
    const ma = mean(closes.slice(n - 20));
    if (closes[n - 2] < prevMa && last > ma) out.push("reclaim_ma20");
  }
  const r = rsiWilder(closes);
  const rPrev = rsiWilder(closes.slice(0, -1));
  if (r !== null && r < 30) out.push("oversold");
  if (rPrev !== null && rPrev < 30 && last > closes[n - 2]) out.push("oversold_bounce");
  return out;
}
