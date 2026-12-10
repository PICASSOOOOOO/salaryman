// Order tickets — the order types and order structures salaryman supports for
// Schwab-connected bots: single orders of every common type, OCO, first-
// triggers (sequences, 1st-triggers-OCO) and brackets.
//
// A ticket is a tree:
//   single  — one order
//   oco     — two or more tickets; when one fills, the rest are cancelled
//   trigger — `first` must fill before `then` is sent
// A bracket is trigger(entry, oco(take-profit, stop)).
//
// Pure module: validation, Schwab JSON conversion and helpers. No I/O.

export const ORDER_TYPES = [
  "MARKET", "LIMIT", "STOP", "STOP_LIMIT", "TRAILING_STOP", "TRAILING_STOP_LIMIT", "MARKET_ON_CLOSE", "LIMIT_ON_CLOSE",
] as const;
export type OrderType = (typeof ORDER_TYPES)[number];

export const ORDER_SIDES = ["BUY", "SELL", "SELL_SHORT", "BUY_TO_COVER"] as const;
export type OrderSide = (typeof ORDER_SIDES)[number];

export const DURATIONS = ["DAY", "GOOD_TILL_CANCEL", "FILL_OR_KILL", "IMMEDIATE_OR_CANCEL"] as const;
export type Duration = (typeof DURATIONS)[number];

/** NORMAL = regular hours, AM = pre-market, PM = after-hours, SEAMLESS = all sessions. */
export const SESSIONS = ["NORMAL", "AM", "PM", "SEAMLESS"] as const;
export type Session = (typeof SESSIONS)[number];

export const TRAIL_BASES = ["LAST", "BID", "ASK", "MARK"] as const;
export type TrailBasis = (typeof TRAIL_BASES)[number];

export interface Trail {
  /** "value" = dollars below/above the best price; "percent" = % below/above. */
  by: "value" | "percent";
  amount: number;
  basis?: TrailBasis;
}

export interface SingleTicket {
  kind: "single";
  symbol: string;
  side: OrderSide;
  quantity: number;
  type: OrderType;
  limitPrice?: number;
  stopPrice?: number;
  trail?: Trail;
  /** TRAILING_STOP_LIMIT only: limit = triggered stop -/+ this many dollars. */
  limitOffset?: number;
  duration?: Duration;
  session?: Session;
}

export interface OcoTicket {
  kind: "oco";
  orders: OrderTicket[];
}

export interface TriggerTicket {
  kind: "trigger";
  first: OrderTicket;
  then: OrderTicket;
}

export type OrderTicket = SingleTicket | OcoTicket | TriggerTicket;

const MAX_DEPTH = 4;
const MAX_LEAVES = 6;
const SYMBOL_RE = /^[A-Z0-9.\/^-]{1,12}$/;

// ── Validation ───────────────────────────────────────────────────────────────

export type TicketParse = { ok: true; ticket: OrderTicket } | { ok: false; error: string };

function num(v: unknown): number | undefined {
  if (v === undefined || v === null || v === "") return undefined;
  const n = Number(v);
  return Number.isFinite(n) ? n : NaN;
}

function parseSingle(raw: Record<string, unknown>, where: string): SingleTicket | string {
  const symbol = String(raw.symbol ?? "").trim().toUpperCase();
  if (!SYMBOL_RE.test(symbol)) return `${where}.symbol is not a valid ticker`;
  const side = String(raw.side ?? "").toUpperCase() as OrderSide;
  if (!ORDER_SIDES.includes(side)) return `${where}.side must be one of ${ORDER_SIDES.join(", ")}`;
  const quantity = Number(raw.quantity);
  if (!Number.isInteger(quantity) || quantity < 1) return `${where}.quantity must be a whole number ≥ 1`;
  const type = String(raw.type ?? "MARKET").toUpperCase() as OrderType;
  if (!ORDER_TYPES.includes(type)) return `${where}.type must be one of ${ORDER_TYPES.join(", ")}`;
  const duration = String(raw.duration ?? "DAY").toUpperCase() as Duration;
  if (!DURATIONS.includes(duration)) return `${where}.duration must be one of ${DURATIONS.join(", ")}`;
  const session = String(raw.session ?? "NORMAL").toUpperCase() as Session;
  if (!SESSIONS.includes(session)) return `${where}.session must be one of ${SESSIONS.join(", ")}`;

  const limitPrice = num(raw.limitPrice);
  const stopPrice = num(raw.stopPrice);
  const limitOffset = num(raw.limitOffset);
  for (const [k, v] of [["limitPrice", limitPrice], ["stopPrice", stopPrice], ["limitOffset", limitOffset]] as const) {
    if (v !== undefined && (Number.isNaN(v) || v <= 0)) return `${where}.${k} must be greater than 0`;
  }

  const t: SingleTicket = { kind: "single", symbol, side, quantity, type, duration, session };

  const needsLimit = type === "LIMIT" || type === "STOP_LIMIT" || type === "LIMIT_ON_CLOSE";
  const needsStop = type === "STOP" || type === "STOP_LIMIT";
  const isTrailing = type === "TRAILING_STOP" || type === "TRAILING_STOP_LIMIT";

  if (needsLimit) { if (limitPrice === undefined) return `${where}: ${type} needs limitPrice`; t.limitPrice = limitPrice; }
  if (needsStop) { if (stopPrice === undefined) return `${where}: ${type} needs stopPrice`; t.stopPrice = stopPrice; }
  if (isTrailing) {
    const tr = raw.trail as Record<string, unknown> | undefined;
    if (!tr || typeof tr !== "object") return `${where}: ${type} needs trail { by, amount }`;
    const by = tr.by === "percent" ? "percent" : tr.by === "value" ? "value" : null;
    if (!by) return `${where}.trail.by must be "value" or "percent"`;
    const amount = Number(tr.amount);
    if (!Number.isFinite(amount) || amount <= 0) return `${where}.trail.amount must be greater than 0`;
    if (by === "percent" && amount >= 100) return `${where}.trail.amount must be under 100%`;
    const basis = String(tr.basis ?? "LAST").toUpperCase() as TrailBasis;
    if (!TRAIL_BASES.includes(basis)) return `${where}.trail.basis must be one of ${TRAIL_BASES.join(", ")}`;
    t.trail = { by, amount, basis };
    if (type === "TRAILING_STOP_LIMIT") {
      if (limitOffset === undefined) return `${where}: TRAILING_STOP_LIMIT needs limitOffset`;
      t.limitOffset = limitOffset;
    }
  }
  if((type === "MARKET_ON_CLOSE" || type === "LIMIT_ON_CLOSE") && session !== "NORMAL") {
    return `${where}: ${type} only works in the NORMAL session`;
  }
  if (type === "MARKET" && session !== "NORMAL") {
    return `${where}: Schwab only accepts LIMIT orders outside regular hours — use type LIMIT for session ${session}`;
  }
  return t;
}

function parseNode(raw: unknown, where: string, depth: number, leaves: { n: number }): OrderTicket | string {
  if (depth > MAX_DEPTH) return `${where}: orders can be nested at most ${MAX_DEPTH} levels`;
  if (!raw || typeof raw !== "object") return `${where}: expected an order object`;
  const r = raw as Record<string, unknown>;
  const kind = r.kind ?? "single";
  if (kind === "single") {
    leaves.n++;
    if (leaves.n > MAX_LEAVES) return `a ticket can contain at most ${MAX_LEAVES} orders`;
    return parseSingle(r, where);
  }
  if (kind === "oco") {
    if (!Array.isArray(r.orders) || r.orders.length < 2) return `${where}.orders: OCO needs at least 2 orders`;
    const orders: OrderTicket[] = [];
    for (let i = 0; i < r.orders.length; i++) {
      const c = parseNode(r.orders[i], `${where}.orders[${i}]`, depth + 1, leaves);
      if (typeof c === "string") return c;
      orders.push(c);
    }
    return { kind: "oco", orders };
  }
  if (kind === "trigger") {
    const first = parseNode(r.first, `${where}.first`, depth + 1, leaves);
    if (typeof first === "string") return first;
    const then = parseNode(r.then, `${where}.then`, depth + 1, leaves);
    if (typeof then === "string") return then;
    return { kind: "trigger", first, then };
  }
  return `${where}.kind must be "single", "oco" or "trigger"`;
}

export function parseOrderTicket(raw: unknown): TicketParse {
  const r = parseNode(raw, "order", 0, { n: 0 });
  return typeof r === "string" ? { ok: false, error: r } : { ok: true, ticket: r };
}

// ── Helpers ─────────────────────────────────────────────────────────────────

/** Schwab price increments: pennies at $1+, hundredths of a cent below. */
export function roundPrice(p: number): number {
  return p >= 1 ? Math.round(p * 100) / 100 : Math.round(p * 10000) / 10000;
}

export function leaves(t: OrderTicket): SingleTicket[] {
  if (t.kind === "single") return [t];
  if (t.kind === "oco") return t.orders.flatMap(leaves);
  return [...leaves(t.first), ...leaves(t.then)];
}

export function primarySymbol(t: OrderTicket): string {
  return leaves(t)[0].symbol;
}

export function describeTicket(t: OrderTicket): string {
  if (t.kind === "oco") return `OCO[${t.orders.map(describeTicket).join(" | ")}]`;
  if (t.kind === "trigger") return `${describeTicket(t.first)} → ${describeTicket(t.then)}`;
  const px = [
    t.limitPrice !== undefined ? `lmt ${t.limitPrice}` : "",
    t.stopPrice !== undefined ? `stp ${t.stopPrice}` : "",
    t.trail ? `trail ${t.trail.by === "percent" ? `${t.trail.amount}%` : `$${t.trail.amount}`}` : "",
  ].filter(Boolean).join(" ");
  return `${t.side} ${t.quantity} ${t.symbol} ${t.type}${px ? ` ${px}` : ""}${t.duration && t.duration !== "DAY" ? ` ${t.duration}` : ""}`;
}

export interface BracketSpec {
  symbol: string;
  quantity: number;
  /** Entry side: BUY (long) or SELL_SHORT. Exits use the opposite side. */
  side?: "BUY" | "SELL_SHORT";
  entryType?: "MARKET" | "LIMIT";
  entryLimitPrice?: number;
  /** Reference price used to place the exit prices (last price for market entries). */
  referencePrice: number;
  takeProfitPercent?: number;
  stopLossPercent?: number;
  /** If set, the protective stop is a trailing stop by this % instead of a fixed stop. */
  trailingStopPercent?: number;
  /** Exact prices; these win over the percentages above. */
  stopPrice?: number;
  targetPrice?: number;
}

/**
 * Entry that, once filled, sends a GTC take-profit limit and a GTC stop (or
 * trailing stop) as an OCO pair — thinkorswim's "1st triggers OCO" bracket.
 * Returns a plain single entry when neither exit is configured.
 */
export function buildBracket(spec: BracketSpec): OrderTicket {
  const side = spec.side ?? "BUY";
  const exitSide: OrderSide = side === "BUY" ? "SELL" : "BUY_TO_COVER";
  const dir = side === "BUY" ? 1 : -1;
  const entryType = spec.entryType ?? "MARKET";
  const entry: SingleTicket = {
    kind: "single", symbol: spec.symbol, side, quantity: spec.quantity, type: entryType,
    ...(entryType === "LIMIT" ? { limitPrice: roundPrice(spec.entryLimitPrice ?? spec.referencePrice) } : {}),
    duration: "DAY", session: "NORMAL",
  };
  const ref = entryType === "LIMIT" ? (spec.entryLimitPrice ?? spec.referencePrice) : spec.referencePrice;
  const exits: SingleTicket[] = [];

  if (spec.targetPrice !== undefined || (spec.takeProfitPercent && spec.takeProfitPercent > 0)) {
    exits.push({
      kind: "single", symbol: spec.symbol, side: exitSide, quantity: spec.quantity, type: "LIMIT",
      limitPrice: roundPrice(spec.targetPrice ?? ref * (1 + dir * spec.takeProfitPercent! / 100)),
      duration: "GOOD_TILL_CANCEL", session: "NORMAL",
    });
  }
  if (spec.stopPrice !== undefined) {
    exits.push({
      kind: "single", symbol: spec.symbol, side: exitSide, quantity: spec.quantity, type: "STOP",
      stopPrice: roundPrice(spec.stopPrice), duration: "GOOD_TILL_CANCEL", session: "NORMAL",
    });
  } else if (spec.trailingStopPercent && spec.trailingStopPercent > 0) {
    exits.push({
      kind: "single", symbol: spec.symbol, side: exitSide, quantity: spec.quantity, type: "TRAILING_STOP",
      trail: { by: "percent", amount: spec.trailingStopPercent, basis: "LAST" },
      duration: "GOOD_TILL_CANCEL", session: "NORMAL",
    });
  } else if (spec.stopLossPercent && spec.stopLossPercent > 0) {
    exits.push({
      kind: "single", symbol: spec.symbol, side: exitSide, quantity: spec.quantity, type: "STOP",
      stopPrice: roundPrice(ref * (1 - dir * spec.stopLossPercent / 100)),
      duration: "GOOD_TILL_CANCEL", session: "NORMAL",
    });
  }

  if (exits.length === 0) return entry;
  const then: OrderTicket = exits.length === 1 ? exits[0] : { kind: "oco", orders: exits };
  return { kind: "trigger", first: entry, then };
}

// ── Schwab JSON ─────────────────────────────────────────────────────────────

type SchwabOrder = Record<string, unknown>;

function singleToSchwab(t: SingleTicket): SchwabOrder {
  const o: SchwabOrder = {
    orderType: t.type,
    session: t.session ?? "NORMAL",
    duration: t.duration ?? "DAY",
    orderStrategyType: "SINGLE",
    orderLegCollection: [{
      instruction: t.side,
      quantity: t.quantity,
      instrument: { symbol: t.symbol, assetType: "EQUITY" },
    }],
  };
  if (t.limitPrice !== undefined) o.price = roundPrice(t.limitPrice);
  if (t.stopPrice !== undefined) o.stopPrice = roundPrice(t.stopPrice);
  if (t.trail) {
    o.stopPriceLinkBasis = t.trail.basis ?? "LAST";
    o.stopPriceLinkType = t.trail.by === "percent" ? "PERCENT" : "VALUE";
    o.stopPriceOffset = t.trail.amount;
    if (t.type === "TRAILING_STOP_LIMIT") {
      o.priceLinkBasis = t.trail.basis ?? "LAST";
      o.priceLinkType = "VALUE";
      o.priceOffset = t.limitOffset;
    }
  }
  return o;
}

/** Converts a ticket to the order JSON Schwab's Trader API expects (POST /accounts/{hash}/orders). */
export function toSchwabOrder(t: OrderTicket): SchwabOrder {
  if (t.kind === "single") return singleToSchwab(t);
  if (t.kind === "oco") {
    return { orderStrategyType: "OCO", childOrderStrategies: t.orders.map(toSchwabOrder) };
  }
  // Schwab's TRIGGER: the parent is a real order with the child strategy attached.
  const first = t.first;
  if (first.kind === "single") {
    return { ...singleToSchwab(first), orderStrategyType: "TRIGGER", childOrderStrategies: [toSchwabOrder(t.then)] };
  }
  if (first.kind === "trigger") {
    // trigger(trigger(a, b), c) == a → b → c : attach c to the end of the inner chain.
    return toSchwabOrder({ kind: "trigger", first: first.first, then: { kind: "trigger", first: first.then, then: t.then } });
  }
  // An OCO can't be a trigger parent at Schwab.
  throw new Error("An OCO group can't trigger another order — put the OCO last");
}

/** Validates that a ticket can be sent to Schwab (structure the API accepts). */
export function checkSchwabCompatible(t: OrderTicket): string | null {
  try { toSchwabOrder(t); return null; } catch (e) { return (e as Error).message; }
}
