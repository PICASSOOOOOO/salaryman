import { describe, it, expect } from "vitest";
import { parseOrderTicket, toSchwabOrder, buildBracket, roundPrice, describeTicket, type OrderTicket } from "../lib/order-ticket";
import { initState, stepTicket, dayOrderExpired, type NodeState } from "../lib/paper-order-sim";
import { summarizeBracket, overallStatus, matchRecentOrder, type SchwabOrderResponse } from "../lib/broker-order-tree";

// 2026-12-08 is a Tuesday. 15:00Z = 10:00 New York.
const T = (iso: string) => new Date(iso);
const OPEN = T("2026-12-08T15:00:00Z");
const q = (last: number) => ({ last, bid: last - 0.01, ask: last + 0.01 });

function ticket(raw: unknown): OrderTicket {
  const r = parseOrderTicket(raw);
  if (!r.ok) throw new Error(r.error);
  return r.ticket;
}

describe("order tickets", () => {
  it("validates required prices per order type", () => {
    expect(parseOrderTicket({ symbol: "AAPL", side: "BUY", quantity: 1, type: "LIMIT" }).ok).toBe(false);
    expect(parseOrderTicket({ symbol: "AAPL", side: "SELL", quantity: 1, type: "STOP_LIMIT", stopPrice: 10 }).ok).toBe(false);
    expect(parseOrderTicket({ symbol: "AAPL", side: "SELL", quantity: 1, type: "TRAILING_STOP" }).ok).toBe(false);
    expect(parseOrderTicket({ symbol: "AAPL", side: "BUY", quantity: 1.5, type: "MARKET" }).ok).toBe(false);
    expect(parseOrderTicket({ symbol: "AAPL", side: "BUY", quantity: 1, type: "MARKET", session: "PM" }).ok).toBe(false);
    expect(parseOrderTicket({ kind: "oco", orders: [{ symbol: "AAPL", side: "SELL", quantity: 1, type: "MARKET" }] }).ok).toBe(false);
  });

  it("converts a trailing stop to Schwab's fields", () => {
    const o = toSchwabOrder(ticket({ symbol: "spy", side: "SELL", quantity: 5, type: "TRAILING_STOP", trail: { by: "percent", amount: 3 }, duration: "GOOD_TILL_CANCEL" }));
    expect(o.orderType).toBe("TRAILING_STOP");
    expect(o.stopPriceLinkType).toBe("PERCENT");
    expect(o.stopPriceOffset).toBe(3);
    expect(o.stopPriceLinkBasis).toBe("LAST");
    expect(o.duration).toBe("GOOD_TILL_CANCEL");
    expect((o.orderLegCollection as Array<{ instrument: { symbol: string } }>)[0].instrument.symbol).toBe("SPY");
  });

  it("builds a bracket as TRIGGER → OCO(limit, stop)", () => {
    const b = buildBracket({ symbol: "AAPL", quantity: 10, referencePrice: 200, takeProfitPercent: 5, stopLossPercent: 2 });
    const o = toSchwabOrder(b);
    expect(o.orderStrategyType).toBe("TRIGGER");
    const oco = (o.childOrderStrategies as Array<Record<string, unknown>>)[0];
    expect(oco.orderStrategyType).toBe("OCO");
    const [tp, sl] = oco.childOrderStrategies as Array<Record<string, unknown>>;
    expect(tp.orderType).toBe("LIMIT");
    expect(tp.price).toBe(210);
    expect(sl.orderType).toBe("STOP");
    expect(sl.stopPrice).toBe(196);
    expect(describeTicket(b)).toContain("OCO");
  });

  it("uses a trailing stop in the bracket when trailingStopPercent is set", () => {
    const b = buildBracket({ symbol: "AAPL", quantity: 1, referencePrice: 100, stopLossPercent: 2, trailingStopPercent: 1.5 });
    const o = toSchwabOrder(b);
    expect((o.childOrderStrategies as Array<Record<string, unknown>>)[0].orderType).toBe("TRAILING_STOP");
  });

  it("flattens sequences and refuses an OCO as a trigger parent", () => {
    const seq = ticket({ kind: "trigger",
      first: { kind: "trigger", first: { symbol: "A", side: "BUY", quantity: 1, type: "MARKET" }, then: { symbol: "B", side: "BUY", quantity: 1, type: "MARKET" } },
      then: { symbol: "C", side: "BUY", quantity: 1, type: "MARKET" } });
    const o = toSchwabOrder(seq);
    const child = (o.childOrderStrategies as Array<Record<string, unknown>>)[0];
    expect(child.orderStrategyType).toBe("TRIGGER");
    expect(((child.childOrderStrategies as Array<Record<string, unknown>>)[0].orderLegCollection as Array<{ instrument: { symbol: string } }>)[0].instrument.symbol).toBe("C");
    const bad = ticket({ kind: "trigger",
      first: { kind: "oco", orders: [{ symbol: "A", side: "SELL", quantity: 1, type: "MARKET" }, { symbol: "A", side: "SELL", quantity: 1, type: "MARKET" }] },
      then: { symbol: "B", side: "BUY", quantity: 1, type: "MARKET" } });
    expect(() => toSchwabOrder(bad)).toThrow();
  });

  it("rounds to Schwab price increments", () => {
    expect(roundPrice(12.3456)).toBe(12.35);
    expect(roundPrice(0.123456)).toBe(0.1235);
  });
});

describe("paper simulator", () => {
  it("fills a bracket entry, then OCO: target fills and cancels the stop", () => {
    const b = buildBracket({ symbol: "AAPL", quantity: 10, referencePrice: 100, takeProfitPercent: 5, stopLossPercent: 2 });
    const s = initState(b, true, OPEN);
    expect(stepTicket(b, s, { AAPL: q(100) }, OPEN).length).toBe(1); // entry
    expect(stepTicket(b, s, { AAPL: q(103) }, OPEN).length).toBe(0);
    const fills = stepTicket(b, s, { AAPL: q(105.5) }, OPEN);
    expect(fills[0].side).toBe("SELL");
    expect(s.status).toBe("FILLED");
    const oco = s.children![1];
    expect(oco.children![1].status).toBe("CANCELED");
  });

  it("trailing stop follows the high and fires on the pullback", () => {
    const t = ticket({ symbol: "SPY", side: "SELL", quantity: 1, type: "TRAILING_STOP", trail: { by: "value", amount: 2 } });
    const s = initState(t, true, OPEN);
    for (const p of [100, 104, 108]) expect(stepTicket(t, s, { SPY: q(p) }, OPEN).length).toBe(0);
    expect(stepTicket(t, s, { SPY: q(106.5) }, OPEN).length).toBe(0); // stop at 106
    expect(stepTicket(t, s, { SPY: q(105.9) }, OPEN)[0].price).toBe(105.9);
  });

  it("stop-limit triggers, then only fills inside the limit", () => {
    const t = ticket({ symbol: "X", side: "SELL", quantity: 1, type: "STOP_LIMIT", stopPrice: 50, limitPrice: 49.5 });
    const s = initState(t, true, OPEN);
    expect(stepTicket(t, s, { X: q(49) }, OPEN).length).toBe(0); // gapped below the limit
    expect((s as NodeState).triggered).toBe(true);
    expect(stepTicket(t, s, { X: q(49.6) }, OPEN).length).toBe(1);
  });

  it("DAY orders expire at the close; GTC orders don't; FOK cancels if not filled", () => {
    const day = ticket({ symbol: "X", side: "BUY", quantity: 1, type: "LIMIT", limitPrice: 10 });
    const s = initState(day, true, OPEN);
    stepTicket(day, s, { X: q(12) }, T("2026-12-08T21:01:00Z")); // 16:01 NY
    expect(s.status).toBe("EXPIRED");
    const gtc = ticket({ symbol: "X", side: "BUY", quantity: 1, type: "LIMIT", limitPrice: 10, duration: "GOOD_TILL_CANCEL" });
    const g = initState(gtc, true, OPEN);
    stepTicket(gtc, g, { X: q(12) }, T("2026-12-09T21:01:00Z"));
    expect(g.status).toBe("WORKING");
    const fok = ticket({ symbol: "X", side: "BUY", quantity: 1, type: "LIMIT", limitPrice: 10, duration: "FILL_OR_KILL" });
    const f = initState(fok, true, OPEN);
    stepTicket(fok, f, { X: q(12) }, OPEN);
    expect(f.status).toBe("CANCELED");
  });

  it("an order placed after the close is good for the next trading day", () => {
    const fridayEvening = "2026-12-11T22:00:00Z"; // Fri 17:00 NY
    expect(dayOrderExpired(fridayEvening, "NORMAL", T("2026-12-14T15:00:00Z"))).toBe(false); // Mon 10:00
    expect(dayOrderExpired(fridayEvening, "NORMAL", T("2026-12-14T21:30:00Z"))).toBe(true);  // Mon 16:30
  });
});

describe("Schwab order responses", () => {
  const bracket = (exitStatus: string, stopStatus: string): SchwabOrderResponse => ({
    orderId: 1, status: "FILLED", orderType: "MARKET", orderStrategyType: "TRIGGER", filledQuantity: 10,
    orderLegCollection: [{ instruction: "BUY", quantity: 10, instrument: { symbol: "AAPL" } }],
    orderActivityCollection: [{ executionLegs: [{ price: 100, quantity: 10 }] }],
    childOrderStrategies: [{
      orderStrategyType: "OCO",
      childOrderStrategies: [
        { orderId: 2, status: exitStatus, orderType: "LIMIT", orderLegCollection: [{ instruction: "SELL", quantity: 10, instrument: { symbol: "AAPL" } }],
          orderActivityCollection: exitStatus === "FILLED" ? [{ executionLegs: [{ price: 105, quantity: 10 }] }] : [] },
        { orderId: 3, status: stopStatus, orderType: "STOP", orderLegCollection: [{ instruction: "SELL", quantity: 10, instrument: { symbol: "AAPL" } }] },
      ],
    }],
  });

  it("finds working exits to cancel before a bot-side exit", () => {
    const s = summarizeBracket(bracket("WORKING", "AWAITING_STOP_CONDITION"));
    expect(s.entry?.avgFillPrice).toBe(100);
    expect(s.workingExitIds).toEqual(["2", "3"]);
    expect(s.exitFilled).toBe(null);
    expect(overallStatus(bracket("WORKING", "AWAITING_STOP_CONDITION"))).toBe("WORKING");
  });

  it("reports a broker-side exit fill so the bot doesn't sell again", () => {
    const s = summarizeBracket(bracket("FILLED", "CANCELED"));
    expect(s.exitFilled?.avgFillPrice).toBe(105);
    expect(s.workingExitIds.length).toBe(0);
  });

  it("recovers an order ID from recent orders", () => {
    const recent: SchwabOrderResponse[] = [
      { orderId: 9, enteredTime: "2026-12-08T15:00:01Z", quantity: 10, orderLegCollection: [{ instruction: "BUY", instrument: { symbol: "AAPL" } }] },
      { orderId: 8, enteredTime: "2026-12-08T14:00:00Z", quantity: 10, orderLegCollection: [{ instruction: "BUY", instrument: { symbol: "AAPL" } }] },
    ];
    expect(matchRecentOrder(recent, "AAPL", "BUY", 10, Date.parse("2026-12-08T15:00:00Z"))).toBe("9");
    expect(matchRecentOrder(recent, "AAPL", "SELL", 10, 0)).toBe(null);
  });
});
