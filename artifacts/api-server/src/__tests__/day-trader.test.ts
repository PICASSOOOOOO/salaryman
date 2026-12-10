import { describe, it, expect } from "vitest";
import {
  parseDayTraderConfig, sessionInfo, entryWindowOpen, checkEntry, planExit, sizeTrade, riskGate, dailySetups,
  type DayTraderConfig,
} from "../lib/day-trader";
import { buildBracket, toSchwabOrder } from "../lib/order-ticket";
import type { SchwabCandle } from "../lib/schwab-api";

// The worked example from day-trader-skill's docs: TSLA, Mon 2026-10-19 (EDT = UTC-4).
const at = (hhmm: string, date = "2026-10-19") => new Date(`${date}T${hhmm}:00-04:00`);
function bar(hhmm: string, o: number, h: number, l: number, c: number, v = 100_000): SchwabCandle {
  return { open: o, high: h, low: l, close: c, volume: v, datetime: at(hhmm).getTime() } as SchwabCandle;
}
const TSLA: SchwabCandle[] = [
  bar("09:30", 356, 360.10, 354.47, 359.00, 300_000),
  bar("09:35", 359, 362.18, 357.20, 361.00, 200_000),
  bar("09:40", 361, 361.90, 358.00, 360.50, 150_000),
  bar("09:45", 360.5, 362.50, 359.80, 361.20), // wick above, close below → not a trigger
  bar("09:50", 361, 362.00, 360.10, 361.68),
  bar("09:55", 361.5, 362.10, 360.90, 362.18), // close AT the high → not above it
  bar("10:00", 362, 362.30, 361.00, 361.50),
  bar("10:05", 361.5, 362.10, 361.00, 361.68),
  bar("10:10", 361.7, 364.50, 361.60, 364.18, 250_000), // closes above → trigger at 10:15
  bar("10:15", 364.2, 365.00, 363.80, 364.90),           // still open at 10:16
];

function cfg(over: Record<string, unknown> = {}): DayTraderConfig {
  const r = parseDayTraderConfig({ watchlist: ["TSLA"], budget: 5000, targetR: 1, ...over });
  if (!r.ok) throw new Error(r.error);
  return r.config;
}

describe("config", () => {
  it("fills defaults and validates", () => {
    const c = cfg();
    expect(c.stop).toBe("or-mid");
    expect(c.maxLossPerTradeUsd).toBe(50);
    expect(parseDayTraderConfig({ watchlist: [] }).ok).toBe(false);
    expect(parseDayTraderConfig({ watchlist: ["TSLA"], stop: "wide" }).ok).toBe(false);
    expect(parseDayTraderConfig({ watchlist: ["TSLA"], setup: "level", levels: { TSLA: 371.2 } }).ok).toBe(false); // needs pct/atr stop
    expect(parseDayTraderConfig({ watchlist: ["TSLA"], setup: "level", levels: { TSLA: 371.2 }, stop: "pct:1" }).ok).toBe(true);
    expect(parseDayTraderConfig({ watchlist: ["TSLA"], orMinutes: 12 }).ok).toBe(false);
  });
});

describe("calendar", () => {
  it("knows holidays, weekends and early closes", () => {
    const c = cfg();
    expect(sessionInfo(at("11:00", "2026-11-26"), c).open).toBe(false);
    expect(sessionInfo(at("11:00", "2026-10-18"), c).reason).toBe("weekend");
    const early = sessionInfo(at("11:00", "2026-11-27"), c);
    expect(early.earlyClose).toBe(true);
    expect(early.entriesUntil).toBe(12 * 60 + 30);
    expect(early.flatBy).toBe(12 * 60 + 55);
  });
  it("entry window: not before 9:45 or after 15:30", () => {
    const c = cfg();
    expect(entryWindowOpen(at("09:40"), sessionInfo(at("09:40"), c)).ok).toBe(false);
    expect(entryWindowOpen(at("10:16"), sessionInfo(at("10:16"), c)).ok).toBe(true);
    expect(entryWindowOpen(at("15:31"), sessionInfo(at("15:31"), c)).ok).toBe(false);
  });
});

describe("entry", () => {
  it("triggers on the first CLOSE above the opening-range high", () => {
    const e = checkEntry(TSLA, at("10:16"), cfg());
    expect(e.status).toBe("triggered");
    if (e.status !== "triggered") return;
    expect(e.price).toBe(364.18);
    expect(e.barClose).toBe(10 * 60 + 15);
    expect(e.or!.high).toBe(362.18);
    expect(e.or!.low).toBe(354.47);
  });
  it("waits while the 10:10 bar is still open", () => {
    expect(checkEntry(TSLA, at("10:12"), cfg()).status).toBe("waiting");
  });
  it("says the range is forming before 9:45", () => {
    expect(checkEntry(TSLA, at("09:42"), cfg()).status).toBe("forming");
  });
  it("volume filter can reject the trigger bar", () => {
    expect(checkEntry(TSLA, at("10:16"), cfg({ minVolumeX: 2 })).status).toBe("waiting");
  });
});

describe("exit plan + sizing (the reel)", () => {
  const e = checkEntry(TSLA, at("10:16"), cfg());
  if (e.status !== "triggered") throw new Error("no trigger");
  const p = planExit({ entry: e.price, or: e.or, stop: "or-mid", targetR: 1, flatBy: 15 * 60 + 55 });

  it("stop at the OR midpoint rounded down, 1R target", () => {
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.plan.stop).toBe(358.32);
    expect(p.plan.target).toBe(370.04);
    expect(p.plan.riskPerShare).toBe(5.86);
  });

  it("sizes 8 shares, decided by max loss", () => {
    if (!p.ok) return;
    const s = sizeTrade(p.plan, cfg(), 5000);
    expect(s.shares).toBe(8);
    expect(s.decidedBy).toBe("max loss");
    expect(s.maxLossUsd).toBe(46.88);
  });

  it("refuses a stop that is too tight", () => {
    expect(planExit({ entry: 100, stop: "pct:0.01", targetR: 2, flatBy: 955 }).ok).toBe(false);
  });

  it("brackets with the exact plan prices", () => {
    if (!p.ok) return;
    const o = toSchwabOrder(buildBracket({ symbol: "TSLA", quantity: 8, referencePrice: 364.18, stopPrice: p.plan.stop, targetPrice: p.plan.target }));
    const [tp, sl] = ((o.childOrderStrategies as Array<Record<string, unknown>>)[0].childOrderStrategies as Array<Record<string, unknown>>);
    expect(tp.price).toBe(370.04);
    expect(sl.stopPrice).toBe(358.32);
  });
});

describe("risk gate", () => {
  const c = cfg();
  const plan = { entry: 364.18, stop: 358.32, target: 370.04, riskPerShare: 5.86, rewardRisk: 1, stopRule: "or-mid", flatBy: 955 };
  const ctx = (over = {}) => ({ now: at("10:16"), session: sessionInfo(at("10:16"), c), budgetUsd: 5000, todayEntries: [], todayOrders: 0, ...over });

  it("passes the reel order", () => {
    expect(riskGate("TSLA", plan, 8, c, ctx()).verdict).toBe("PASS");
  });
  it("blocks over the max loss, a duplicate, the daily loss and outside the window", () => {
    expect(riskGate("TSLA", plan, 9, c, ctx()).blocks.some(b => b.startsWith("loss"))).toBe(true);
    expect(riskGate("TSLA", plan, 8, c, ctx({ todayEntries: [{ symbol: "TSLA", maxLossUsd: 40 }] })).blocks.some(b => b.startsWith("duplicate"))).toBe(true);
    expect(riskGate("TSLA", plan, 8, c, ctx({ todayEntries: [{ symbol: "A", maxLossUsd: 50 }, { symbol: "B", maxLossUsd: 60 }] })).blocks.some(b => b.startsWith("daily loss"))).toBe(true);
    expect(riskGate("TSLA", plan, 8, c, ctx({ now: at("09:40"), session: sessionInfo(at("09:40"), c) })).verdict).toBe("BLOCK");
  });
  it("measures risk from a fresher, higher price", () => {
    const v = riskGate("TSLA", plan, 8, c, ctx({ freshPrice: 366 }));
    expect(v.measuredEntry).toBe(366);
    expect(v.blocks.some(b => b.startsWith("loss"))).toBe(true); // 8 × 7.68 = 61.44 > 50
  });
  it("blocks tickers on the blocked list", () => {
    expect(riskGate("TSLA", plan, 8, cfg({ blocked: ["tsla"] }), ctx()).verdict).toBe("BLOCK");
  });
});

describe("daily setups", () => {
  it("finds a 20-day closing-high breakout and an oversold reading", () => {
    const up = [...Array.from({ length: 20 }, (_, i) => 100 + (i % 3)), 110];
    expect(dailySetups(up)).toContain("breakout_20d");
    const down = Array.from({ length: 30 }, (_, i) => 100 - i * 2);
    expect(dailySetups(down)).toContain("oversold");
  });
});
