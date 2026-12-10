// Paper-trading simulator for order tickets. Each cycle, `stepTicket()` checks
// every working order against the latest quote and fills, triggers, cancels
// (OCO) or expires it — the same lifecycle Schwab runs for live orders.
//
// Pure module: the caller persists `TicketState` (JSON) between cycles.
// Fills are checked once per cycle, so a paper fill uses the price seen at that
// moment, not the exact tick a real order would get.

import type { OrderTicket, SingleTicket } from "./order-ticket";

export type NodeStatus = "WAITING" | "WORKING" | "FILLED" | "CANCELED" | "EXPIRED";

export interface NodeState {
  status: NodeStatus;
  activatedAt?: string;
  fillPrice?: number;
  filledAt?: string;
  /** Best price seen since activation (trailing stops). */
  extreme?: number;
  /** STOP_LIMIT / TRAILING_STOP_LIMIT: stop touched, now working as a limit. */
  triggered?: boolean;
  /** Limit price set when a TRAILING_STOP_LIMIT triggers. */
  activeLimit?: number;
  children?: NodeState[];
}

export interface SimQuote { last: number; bid?: number; ask?: number }

export interface SimFill {
  symbol: string;
  side: SingleTicket["side"];
  quantity: number;
  price: number;
  type: SingleTicket["type"];
  at: string;
}

function isBuy(side: SingleTicket["side"]): boolean {
  return side === "BUY" || side === "BUY_TO_COVER";
}

export function initState(t: OrderTicket, active = true, now = new Date()): NodeState {
  const status: NodeStatus = active ? "WORKING" : "WAITING";
  const activatedAt = active ? now.toISOString() : undefined;
  if (t.kind === "single") return { status, activatedAt };
  if (t.kind === "oco") return { status, activatedAt, children: t.orders.map(o => initState(o, active, now)) };
  return { status, activatedAt, children: [initState(t.first, active, now), initState(t.then, false, now)] };
}

function activate(t: OrderTicket, s: NodeState, now: Date): void {
  s.status = "WORKING";
  s.activatedAt = now.toISOString();
  if (t.kind === "oco") t.orders.forEach((o, i) => activate(o, s.children![i], now));
  if (t.kind === "trigger") activate(t.first, s.children![0], now);
}

export function cancelState(s: NodeState, status: "CANCELED" | "EXPIRED" = "CANCELED"): void {
  if (s.status === "WORKING" || s.status === "WAITING") s.status = status;
  s.children?.forEach(c => cancelState(c, status));
}

function anyFilled(s: NodeState): boolean {
  return s.status === "FILLED" || (s.children?.some(anyFilled) ?? false);
}

export function isDone(s: NodeState): boolean {
  return s.status === "FILLED" || s.status === "CANCELED" || s.status === "EXPIRED";
}

// ── Time helpers (US equity sessions, America/New_York) ────────────────────

function ny(now: Date): { date: string; minutes: number; weekday: string } {
  const parts: Record<string, string> = {};
  for (const p of new Intl.DateTimeFormat("en-US", {
    timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", weekday: "short", hour12: false,
  }).formatToParts(now)) parts[p.type] = p.value;
  const hour = parts.hour === "24" ? 0 : Number(parts.hour);
  return { date: `${parts.year}-${parts.month}-${parts.day}`, minutes: hour * 60 + Number(parts.minute), weekday: parts.weekday };
}

const SESSION_CLOSE_MIN: Record<string, number> = { NORMAL: 16 * 60, AM: 9 * 60 + 30, PM: 20 * 60, SEAMLESS: 20 * 60 };

/** True once a DAY order activated at `activatedAt` is past its session's close. */
export function dayOrderExpired(activatedAt: string, session: string, now: Date): boolean {
  const a = ny(new Date(activatedAt));
  const n = ny(now);
  const close = SESSION_CLOSE_MIN[session] ?? SESSION_CLOSE_MIN.NORMAL;
  // Placed after the close or on a weekend → good for the next trading day.
  const tradeDate = a.minutes >= close || a.weekday === "Sat" || a.weekday === "Sun" ? nextWeekday(a.date) : a.date;
  return n.date > tradeDate || (n.date === tradeDate && n.minutes >= close);
}

function nextWeekday(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() === 0 || d.getUTCDay() === 6);
  return d.toISOString().slice(0, 10);
}

// ── Leaf evaluation ─────────────────────────────────────────────────────────

function basisPrice(q: SimQuote, basis: string | undefined): number {
  switch (basis) {
    case "BID": return q.bid ?? q.last;
    case "ASK": return q.ask ?? q.last;
    case "MARK": return q.bid !== undefined && q.ask !== undefined ? (q.bid + q.ask) / 2 : q.last;
    default: return q.last;
  }
}

function limitHit(buy: boolean, last: number, limit: number): boolean {
  return buy ? last <= limit : last >= limit;
}

function stepLeaf(t: SingleTicket, s: NodeState, q: SimQuote, now: Date): SimFill | null {
  if (s.status !== "WORKING") return null;
  if ((t.duration ?? "DAY") === "DAY" && s.activatedAt && dayOrderExpired(s.activatedAt, t.session ?? "NORMAL", now)) {
    s.status = "EXPIRED";
    return null;
  }
  const buy = isBuy(t.side);
  const last = q.last;
  const nyNow = ny(now);
  let fillAt: number | null = null;

  switch (t.type) {
    case "MARKET":
      fillAt = last;
      break;
    case "MARKET_ON_CLOSE":
      if (nyNow.minutes >= 15 * 60 + 55) fillAt = last;
      break;
    case "LIMIT_ON_CLOSE":
      if (nyNow.minutes >= 15 * 60 + 55 && limitHit(buy, last, t.limitPrice!)) fillAt = last;
      break;
    case "LIMIT":
      if (limitHit(buy, last, t.limitPrice!)) fillAt = last;
      break;
    case "STOP":
      if (buy ? last >= t.stopPrice! : last <= t.stopPrice!) fillAt = last;
      break;
    case "STOP_LIMIT":
      if (!s.triggered && (buy ? last >= t.stopPrice! : last <= t.stopPrice!)) s.triggered = true;
      if (s.triggered && limitHit(buy, last, t.limitPrice!)) fillAt = last;
      break;
    case "TRAILING_STOP":
    case "TRAILING_STOP_LIMIT": {
      const ref = basisPrice(q, t.trail!.basis);
      if (!s.triggered) {
        s.extreme = s.extreme === undefined ? ref : buy ? Math.min(s.extreme, ref) : Math.max(s.extreme, ref);
        const a = t.trail!.amount;
        const stop = t.trail!.by === "percent"
          ? s.extreme * (buy ? 1 + a / 100 : 1 - a / 100)
          : s.extreme + (buy ? a : -a);
        if (buy ? last >= stop : last <= stop) {
          if (t.type === "TRAILING_STOP") { fillAt = last; break; }
          s.triggered = true;
          s.activeLimit = buy ? stop + t.limitOffset! : stop - t.limitOffset!;
        }
      }
      if (s.triggered && s.activeLimit !== undefined && limitHit(buy, last, s.activeLimit)) fillAt = last;
      break;
    }
  }

  if (fillAt === null) {
    // Fill-or-kill / immediate-or-cancel get one chance.
    if (t.duration === "FILL_OR_KILL" || t.duration === "IMMEDIATE_OR_CANCEL") s.status = "CANCELED";
    return null;
  }
  s.status = "FILLED";
  s.fillPrice = fillAt;
  s.filledAt = now.toISOString();
  return { symbol: t.symbol, side: t.side, quantity: t.quantity, price: fillAt, type: t.type, at: s.filledAt };
}

// ── Tree evaluation ─────────────────────────────────────────────────────────

function stepNode(t: OrderTicket, s: NodeState, quotes: Record<string, SimQuote>, now: Date, fills: SimFill[]): void {
  if (s.status !== "WORKING") return;

  if (t.kind === "single") {
    const q = quotes[t.symbol];
    if (!q) return;
    const f = stepLeaf(t, s, q, now);
    if (f) fills.push(f);
    return;
  }

  if (t.kind === "oco") {
    for (let i = 0; i < t.orders.length; i++) {
      stepNode(t.orders[i], s.children![i], quotes, now, fills);
      if (anyFilled(s.children![i])) {
        s.children!.forEach((c, j) => { if (j !== i) cancelState(c); });
        break;
      }
    }
    const kids = s.children!;
    if (kids.some(k => k.status === "FILLED")) s.status = "FILLED";
    else if (kids.every(isDone)) s.status = kids.some(k => k.status === "EXPIRED") ? "EXPIRED" : "CANCELED";
    return;
  }

  // trigger
  const [first, then] = s.children!;
  stepNode(t.first, first, quotes, now, fills);
  if (first.status === "FILLED" && then.status === "WAITING") activate(t.then, then, now);
  if (first.status === "CANCELED" || first.status === "EXPIRED") {
    cancelState(then);
    s.status = first.status;
    return;
  }
  if (then.status === "WORKING") stepNode(t.then, then, quotes, now, fills);
  if (isDone(then)) s.status = then.status;
}

/** Advances a ticket one cycle. Mutates `state`; returns any fills that happened. */
export function stepTicket(t: OrderTicket, state: NodeState, quotes: Record<string, SimQuote>, now = new Date()): SimFill[] {
  const fills: SimFill[] = [];
  stepNode(t, state, quotes, now, fills);
  return fills;
}
