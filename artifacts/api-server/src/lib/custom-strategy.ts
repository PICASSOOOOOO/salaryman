// Custom Rules strategy — the per-user, configurable trading strategy.
//
// Every bot stores its own copy of these settings in
// bot_trade_strategies.parameters (strategyType = "custom_rules"), so each
// user's bot trades its own watchlist with its own entry/exit rules.
//
// This file is pure logic (no DB, no network) so it is easy to unit test and
// safe to extend: add a new indicator by adding it to INDICATORS and
// `indicatorValue()` below.

import type { SchwabCandle, SchwabQuote } from "./schwab-api";
import type { TradeSignal } from "./trading-strategies";

export const CUSTOM_STRATEGY_TYPE = "custom_rules";

// ── Settings shape ───────────────────────────────────────────────────────────

export const INDICATORS = [
  "price",      // last close
  "sma",        // simple moving average of close (period)
  "ema",        // exponential moving average of close (period)
  "rsi",        // relative strength index (period, default 14)
  "vwap",       // volume-weighted average price over the loaded candles
  "bb_upper",   // Bollinger upper band (period, default 20, 2 std dev)
  "bb_lower",   // Bollinger lower band
  "volume",     // last candle volume
  "volume_sma", // average volume (period)
] as const;
export type IndicatorName = (typeof INDICATORS)[number];

export const OPERATORS = [">", "<", ">=", "<=", "crosses_above", "crosses_below"] as const;
export type Operator = (typeof OPERATORS)[number];

export interface IndicatorRef {
  indicator: IndicatorName;
  period?: number;
}

/** One condition, e.g. { left: ema 9, op: "crosses_above", right: ema 21 } or { left: rsi 14, op: "<", right: 30 }. */
export interface Rule {
  left: IndicatorRef;
  op: Operator;
  right: IndicatorRef | number;
}

export interface RuleGroup {
  /** "all" = every rule must be true (AND); "any" = at least one (OR). */
  match: "all" | "any";
  rules: Rule[];
}

export interface CustomStrategyParams {
  /** Symbols this bot trades. Falls back to the default watchlist when empty. */
  watchlist: string[];
  entry: RuleGroup;
  /** Optional rule-based exit, checked on every cycle for open positions. */
  exit?: RuleGroup;
  /** Fixed share count per trade. If omitted, dollarsPerTrade or maxPositionSize is used. */
  quantity?: number;
  /** Dollar amount per trade; shares = floor(dollars / price). */
  dollarsPerTrade?: number;
  /** Close a winning trade at this % gain. Default 2 (same as the built-in strategies). */
  takeProfitPercent?: number;
  /** Trade pre/post-market too (Schwab extended hours). */
  allowExtendedHours?: boolean;
}

export const MAX_WATCHLIST = 25;
export const MAX_RULES = 10;
const MAX_PERIOD = 500;

// ── Validation ───────────────────────────────────────────────────────────────

export type ParseResult =
  | { ok: true; params: CustomStrategyParams }
  | { ok: false; error: string };

function parseRef(raw: unknown, where: string): IndicatorRef | string {
  if (!raw || typeof raw !== "object") return `${where}: expected { indicator, period? }`;
  const r = raw as Record<string, unknown>;
  if (!INDICATORS.includes(r.indicator as IndicatorName)) {
    return `${where}: unknown indicator "${String(r.indicator)}" (use one of ${INDICATORS.join(", ")})`;
  }
  if (r.period !== undefined) {
    const p = Number(r.period);
    if (!Number.isInteger(p) || p < 1 || p > MAX_PERIOD) return `${where}: period must be a whole number 1–${MAX_PERIOD}`;
    return { indicator: r.indicator as IndicatorName, period: p };
  }
  return { indicator: r.indicator as IndicatorName };
}

function parseGroup(raw: unknown, name: string): RuleGroup | string {
  if (!raw || typeof raw !== "object") return `${name}: expected { match, rules }`;
  const g = raw as Record<string, unknown>;
  const match = g.match ?? "all";
  if (match !== "all" && match !== "any") return `${name}.match must be "all" or "any"`;
  if (!Array.isArray(g.rules) || g.rules.length === 0) return `${name}.rules must have at least one rule`;
  if (g.rules.length > MAX_RULES) return `${name}.rules can have at most ${MAX_RULES} rules`;

  const rules: Rule[] = [];
  for (let i = 0; i < g.rules.length; i++) {
    const where = `${name}.rules[${i}]`;
    const r = g.rules[i] as Record<string, unknown>;
    if (!r || typeof r !== "object") return `${where}: expected { left, op, right }`;
    const left = parseRef(r.left, `${where}.left`);
    if (typeof left === "string") return left;
    if (!OPERATORS.includes(r.op as Operator)) return `${where}.op must be one of ${OPERATORS.join(", ")}`;
    let right: IndicatorRef | number;
    if (typeof r.right === "number") {
      if (!Number.isFinite(r.right)) return `${where}.right must be a finite number`;
      right = r.right;
    } else {
      const parsed = parseRef(r.right, `${where}.right`);
      if (typeof parsed === "string") return parsed;
      right = parsed;
    }
    rules.push({ left, op: r.op as Operator, right });
  }
  return { match, rules };
}

/** Validates user-supplied settings. Use before saving so a bad config never reaches the trading loop. */
export function parseCustomStrategyParams(raw: unknown): ParseResult {
  if (!raw || typeof raw !== "object") return { ok: false, error: "parameters must be an object" };
  const p = raw as Record<string, unknown>;

  const watchlistRaw = p.watchlist ?? [];
  if (!Array.isArray(watchlistRaw)) return { ok: false, error: "watchlist must be a list of symbols" };
  const watchlist = [...new Set(watchlistRaw.map(s => String(s).trim().toUpperCase()).filter(Boolean))];
  if (watchlist.length > MAX_WATCHLIST) return { ok: false, error: `watchlist can have at most ${MAX_WATCHLIST} symbols` };
  const bad = watchlist.find(s => !/^[A-Z0-9.\/^-]{1,12}$/.test(s));
  if (bad) return { ok: false, error: `"${bad}" doesn't look like a ticker symbol` };

  const entry = parseGroup(p.entry, "entry");
  if (typeof entry === "string") return { ok: false, error: entry };

  let exit: RuleGroup | undefined;
  if (p.exit !== undefined && p.exit !== null) {
    const parsed = parseGroup(p.exit, "exit");
    if (typeof parsed === "string") return { ok: false, error: parsed };
    exit = parsed;
  }

  const out: CustomStrategyParams = { watchlist, entry, exit };

  if (p.quantity !== undefined) {
    const q = Number(p.quantity);
    if (!Number.isInteger(q) || q < 1) return { ok: false, error: "quantity must be a whole number ≥ 1" };
    out.quantity = q;
  }
  if (p.dollarsPerTrade !== undefined) {
    const d = Number(p.dollarsPerTrade);
    if (!Number.isFinite(d) || d <= 0) return { ok: false, error: "dollarsPerTrade must be greater than 0" };
    out.dollarsPerTrade = d;
  }
  if (p.takeProfitPercent !== undefined) {
    const t = Number(p.takeProfitPercent);
    if (!Number.isFinite(t) || t <= 0 || t > 1000) return { ok: false, error: "takeProfitPercent must be between 0 and 1000" };
    out.takeProfitPercent = t;
  }
  if (p.allowExtendedHours !== undefined) out.allowExtendedHours = p.allowExtendedHours === true;

  return { ok: true, params: out };
}

// ── Indicators (computed over a candle window) ──────────────────────────────

function closes(c: SchwabCandle[]): number[] { return c.map(x => x.close); }

function smaOf(values: number[], period: number): number | null {
  if (values.length < period) return null;
  let s = 0;
  for (let i = values.length - period; i < values.length; i++) s += values[i];
  return s / period;
}

function emaOf(values: number[], period: number): number | null {
  if (values.length < period) return null;
  const k = 2 / (period + 1);
  let e = smaOf(values.slice(0, period), period)!; // seed with SMA
  for (let i = period; i < values.length; i++) e = values[i] * k + e * (1 - k);
  return e;
}

function rsiOf(values: number[], period: number): number | null {
  if (values.length < period + 1) return null;
  // Wilder's smoothing
  let gain = 0, loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = values[i] - values[i - 1];
    if (d > 0) gain += d; else loss -= d;
  }
  gain /= period; loss /= period;
  for (let i = period + 1; i < values.length; i++) {
    const d = values[i] - values[i - 1];
    gain = (gain * (period - 1) + Math.max(d, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-d, 0)) / period;
  }
  if (loss === 0) return gain === 0 ? 50 : 100;
  return 100 - 100 / (1 + gain / loss);
}

function bollinger(values: number[], period: number): { upper: number; lower: number } | null {
  const mid = smaOf(values, period);
  if (mid === null) return null;
  const slice = values.slice(-period);
  const sd = Math.sqrt(slice.reduce((s, v) => s + (v - mid) ** 2, 0) / period);
  return { upper: mid + 2 * sd, lower: mid - 2 * sd };
}

/** Value of an indicator at the last candle of `candles`, or null if there isn't enough data. */
export function indicatorValue(ref: IndicatorRef, candles: SchwabCandle[]): number | null {
  if (candles.length === 0) return null;
  const cl = closes(candles);
  switch (ref.indicator) {
    case "price": return cl[cl.length - 1];
    case "sma": return smaOf(cl, ref.period ?? 20);
    case "ema": return emaOf(cl, ref.period ?? 20);
    case "rsi": return rsiOf(cl, ref.period ?? 14);
    case "vwap": {
      let pv = 0, v = 0;
      for (const c of candles) { pv += ((c.high + c.low + c.close) / 3) * c.volume; v += c.volume; }
      return v === 0 ? null : pv / v;
    }
    case "bb_upper": return bollinger(cl, ref.period ?? 20)?.upper ?? null;
    case "bb_lower": return bollinger(cl, ref.period ?? 20)?.lower ?? null;
    case "volume": return candles[candles.length - 1].volume;
    case "volume_sma": return smaOf(candles.map(c => c.volume), ref.period ?? 20);
  }
}

function sideValue(side: IndicatorRef | number, candles: SchwabCandle[]): number | null {
  return typeof side === "number" ? side : indicatorValue(side, candles);
}

function refLabel(side: IndicatorRef | number): string {
  if (typeof side === "number") return String(side);
  return side.period ? `${side.indicator.toUpperCase()}(${side.period})` : side.indicator.toUpperCase();
}

export interface RuleResult {
  passed: boolean;
  description: string;
  left: number | null;
  right: number | null;
}

/** Evaluates one rule on the latest candle. Crosses compare against the previous candle. */
export function evaluateRule(rule: Rule, candles: SchwabCandle[]): RuleResult {
  const l = sideValue(rule.left, candles);
  const r = sideValue(rule.right, candles);
  const description = `${refLabel(rule.left)} ${rule.op.replace("_", " ")} ${refLabel(rule.right)}`;
  if (l === null || r === null) return { passed: false, description: `${description} (not enough data)`, left: l, right: r };

  let passed: boolean;
  switch (rule.op) {
    case ">": passed = l > r; break;
    case "<": passed = l < r; break;
    case ">=": passed = l >= r; break;
    case "<=": passed = l <= r; break;
    case "crosses_above":
    case "crosses_below": {
      const prev = candles.slice(0, -1);
      const pl = sideValue(rule.left, prev);
      const pr = sideValue(rule.right, prev);
      if (pl === null || pr === null) { passed = false; break; }
      passed = rule.op === "crosses_above" ? pl <= pr && l > r : pl >= pr && l < r;
      break;
    }
  }
  return { passed, description, left: l, right: r };
}

export function evaluateGroup(group: RuleGroup, candles: SchwabCandle[]): { passed: boolean; results: RuleResult[] } {
  const results = group.rules.map(r => evaluateRule(r, candles));
  const passed = group.match === "all" ? results.every(r => r.passed) : results.some(r => r.passed);
  return { passed, results };
}

// ── Strategy runner ─────────────────────────────────────────────────────────

/** Shares to buy at `price` given the user's sizing settings and the strategy's max position (cents). */
export function sizePosition(params: CustomStrategyParams, price: number, maxPositionSizeCents: number): number {
  if (price <= 0) return 0;
  const maxShares = Math.floor(maxPositionSizeCents / 100 / price);
  let shares: number;
  if (params.quantity) shares = params.quantity;
  else if (params.dollarsPerTrade) shares = Math.floor(params.dollarsPerTrade / price);
  else shares = maxShares;
  // Never exceed the strategy's max position size.
  return Math.max(0, Math.min(shares, maxShares));
}

/**
 * Entry signal for one symbol. Long-only: returns BUY when the entry rules
 * pass, otherwise HOLD. Exits are handled for open trades by
 * `shouldExitByRules()` plus the existing stop-loss / trailing / take-profit checks.
 */
export function customRulesSignal(
  candles: SchwabCandle[],
  quote: SchwabQuote,
  maxPositionSizeCents: number,
  rawParams: Record<string, unknown> | undefined,
): TradeSignal {
  const base = {
    symbol: quote.symbol,
    suggestedPrice: quote.lastPrice,
    strategyType: CUSTOM_STRATEGY_TYPE,
  };
  const parsed = parseCustomStrategyParams(rawParams ?? {});
  if (!parsed.ok) {
    return { ...base, action: "HOLD", confidence: 0, suggestedQuantity: 0, reason: `Custom rules invalid: ${parsed.error}`, indicators: {} };
  }
  const params = parsed.params;
  const { passed, results } = evaluateGroup(params.entry, candles);

  const indicators: Record<string, number> = {};
  for (const r of results) {
    if (r.left !== null) indicators[`${r.description}:left`] = r.left;
    if (r.right !== null) indicators[`${r.description}:right`] = r.right;
  }
  const summary = results.map(r => `${r.passed ? "✓" : "✗"} ${r.description}`).join("; ");

  if (!passed) {
    return { ...base, action: "HOLD", confidence: 0, suggestedQuantity: 0, reason: `Entry not met: ${summary}`, indicators };
  }
  const qty = sizePosition(params, quote.lastPrice, maxPositionSizeCents);
  if (qty < 1) {
    return { ...base, action: "HOLD", confidence: 0, suggestedQuantity: 0, reason: `Entry met but position size rounds to 0 shares at $${quote.lastPrice.toFixed(2)}`, indicators };
  }
  // User-defined rules are explicit, so a passing entry is treated as a full-confidence signal.
  return { ...base, action: "BUY", confidence: 1, suggestedQuantity: qty, reason: `Entry met: ${summary}`, indicators };
}

/** True when the user's exit rules say to close an open position. */
export function shouldExitByRules(rawParams: Record<string, unknown> | undefined, candles: SchwabCandle[]): { exit: boolean; reason: string } {
  const parsed = parseCustomStrategyParams(rawParams ?? {});
  if (!parsed.ok || !parsed.params.exit) return { exit: false, reason: "" };
  const { passed, results } = evaluateGroup(parsed.params.exit, candles);
  return { exit: passed, reason: results.filter(r => r.passed).map(r => r.description).join("; ") };
}

/** Take-profit % for any strategy's parameters (defaults to the engine's original 2%). */
export function takeProfitPercentFor(rawParams: Record<string, unknown> | undefined): number {
  const t = Number((rawParams ?? {}).takeProfitPercent);
  return Number.isFinite(t) && t > 0 ? t : 2;
}

/** Watchlist for a strategy, or null to use the engine default. */
export function watchlistFor(rawParams: Record<string, unknown> | undefined): string[] | null {
  const parsed = parseCustomStrategyParams(rawParams ?? {});
  if (parsed.ok && parsed.params.watchlist.length > 0) return parsed.params.watchlist;
  const wl = (rawParams ?? {}).watchlist;
  if (Array.isArray(wl) && wl.length > 0) {
    return [...new Set(wl.map(s => String(s).trim().toUpperCase()).filter(Boolean))].slice(0, MAX_WATCHLIST);
  }
  return null;
}
