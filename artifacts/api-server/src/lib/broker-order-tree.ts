// Reads Schwab order responses (GET /accounts/{hash}/orders/{id}), which nest
// OCO / TRIGGER children in `childOrderStrategies`. Used to keep salaryman's
// trade log in sync with stops and targets that live at the broker.
//
// Pure module.

export interface SchwabOrderResponse {
  orderId?: number | string;
  enteredTime?: string;
  status?: string;
  orderType?: string;
  orderStrategyType?: string;
  quantity?: number;
  filledQuantity?: number;
  price?: number;
  stopPrice?: number;
  orderLegCollection?: Array<{ instruction?: string; quantity?: number; instrument?: { symbol?: string } }>;
  orderActivityCollection?: Array<{ executionLegs?: Array<{ price?: number; quantity?: number }> }>;
  childOrderStrategies?: SchwabOrderResponse[];
}

export interface FlatOrder {
  orderId: string;
  status: string;
  orderType: string;
  instruction: string;
  symbol: string;
  quantity: number;
  filledQuantity: number;
  avgFillPrice: number | null;
  depth: number;
}

/** Statuses where an order can still fill (or is waiting on its parent / stop). */
export const WORKING_STATUSES = new Set([
  "AWAITING_PARENT_ORDER", "AWAITING_CONDITION", "AWAITING_STOP_CONDITION", "AWAITING_MANUAL_REVIEW",
  "ACCEPTED", "AWAITING_UR_OUT", "PENDING_ACTIVATION", "QUEUED", "WORKING", "NEW",
  "AWAITING_RELEASE_TIME", "PENDING_ACKNOWLEDGEMENT", "PENDING_CANCEL", "PENDING_REPLACE", "PENDING_RECALL",
]);
export const DEAD_STATUSES = new Set(["CANCELED", "REJECTED", "EXPIRED", "REPLACED"]);

export function avgFillPrice(o: SchwabOrderResponse): number | null {
  let qty = 0, notional = 0;
  for (const act of o.orderActivityCollection ?? []) {
    for (const leg of act.executionLegs ?? []) {
      if (typeof leg.price === "number" && typeof leg.quantity === "number") {
        qty += leg.quantity;
        notional += leg.price * leg.quantity;
      }
    }
  }
  return qty > 0 ? notional / qty : null;
}

/** Every real order in the tree (OCO containers without legs are skipped). */
export function flattenOrders(o: SchwabOrderResponse, depth = 0, out: FlatOrder[] = []): FlatOrder[] {
  const leg = o.orderLegCollection?.[0];
  if (leg && o.orderId !== undefined) {
    out.push({
      orderId: String(o.orderId),
      status: o.status ?? "UNKNOWN",
      orderType: o.orderType ?? "",
      instruction: leg.instruction ?? "",
      symbol: leg.instrument?.symbol ?? "",
      quantity: o.quantity ?? leg.quantity ?? 0,
      filledQuantity: o.filledQuantity ?? 0,
      avgFillPrice: avgFillPrice(o),
      depth,
    });
  }
  for (const c of o.childOrderStrategies ?? []) flattenOrders(c, depth + 1, out);
  return out;
}

export interface BracketSummary {
  entry: FlatOrder | null;
  /** The protective / target order that filled, if any. */
  exitFilled: FlatOrder | null;
  /** IDs of exit orders still working at Schwab (cancel these before the bot exits on its own). */
  workingExitIds: string[];
  /** Entry was cancelled/rejected/expired without filling. */
  entryDead: boolean;
}

/** Interprets an entry order with attached exits (TRIGGER → OCO). */
export function summarizeBracket(root: SchwabOrderResponse): BracketSummary {
  const all = flattenOrders(root);
  const entry = all.find(o => o.depth === 0) ?? null;
  const exits = all.filter(o => o.depth > 0);
  const exitFilled = exits.find(o => o.status === "FILLED") ?? null;
  const workingExitIds = exits.filter(o => WORKING_STATUSES.has(o.status)).map(o => o.orderId);
  const entryDead = !!entry && DEAD_STATUSES.has(entry.status) && entry.filledQuantity === 0;
  return { entry, exitFilled, workingExitIds, entryDead };
}

/** Overall status of a ticket tree, for display/tracking. */
export function overallStatus(root: SchwabOrderResponse): "WORKING" | "FILLED" | "CANCELED" | "REJECTED" | "EXPIRED" {
  const all = flattenOrders(root);
  if (all.some(o => WORKING_STATUSES.has(o.status))) return "WORKING";
  if (all.some(o => o.status === "FILLED")) return "FILLED";
  const rootStatus = all[0]?.status;
  if (rootStatus === "REJECTED" || rootStatus === "EXPIRED") return rootStatus;
  return "CANCELED";
}

/**
 * Finds the order we just placed when Schwab didn't return its ID: the newest
 * top-level order whose first leg matches symbol, instruction and quantity.
 */
export function matchRecentOrder(
  recent: SchwabOrderResponse[],
  symbol: string,
  instruction: string,
  quantity: number,
  placedAfterMs: number,
): string | null {
  const candidates = recent.filter(o => {
    const leg = o.orderLegCollection?.[0];
    const t = o.enteredTime ? Date.parse(o.enteredTime) : NaN;
    return leg?.instrument?.symbol === symbol && leg?.instruction === instruction
      && (o.quantity ?? leg?.quantity) === quantity
      && (Number.isNaN(t) || t >= placedAfterMs - 5_000);
  });
  candidates.sort((a, b) => Date.parse(b.enteredTime ?? "0") - Date.parse(a.enteredTime ?? "0"));
  return candidates[0]?.orderId !== undefined ? String(candidates[0].orderId) : null;
}
