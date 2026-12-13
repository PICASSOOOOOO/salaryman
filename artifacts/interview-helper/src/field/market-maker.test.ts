// @vitest-environment node
import { describe, expect, it } from "vitest";
import { blackScholesCall, histogram, pnlVsRealizedVol, simulateMarketMaker, type MarketMakerInputs } from "./market-maker";

const base: MarketMakerInputs = {
  spot: 100, strike: 100, days: 30, rate: 0.05, impliedVol: 0.2, realizedVol: 0.2, spread: 0.1, paths: 2000, side: "sell", seed: 7,
};

describe("THE FIELD market maker engine", () => {
  it("prices the textbook Black-Scholes call", () => {
    expect(blackScholesCall(100, 100, 1, 0.05, 0.2).price).toBeCloseTo(10.4506, 3);
  });

  it("earns about half the spread when realized equals implied", () => {
    const r = simulateMarketMaker(base);
    expect(r.meanPnl).toBeGreaterThan(0.05 - 0.04);
    expect(r.meanPnl).toBeLessThan(0.05 + 0.04);
    expect(r.tradePrice).toBeCloseTo(r.fairPrice + 0.05, 10);
  });

  it("the short loses when realized > implied and wins when realized < implied", () => {
    expect(simulateMarketMaker({ ...base, realizedVol: 0.3 }).meanPnl).toBeLessThan(0);
    expect(simulateMarketMaker({ ...base, realizedVol: 0.1 }).meanPnl).toBeGreaterThan(0.05);
  });

  it("flipping the side mirrors the hedged book but still earns the spread", () => {
    const sell = simulateMarketMaker({ ...base, realizedVol: 0.3 });
    const buy = simulateMarketMaker({ ...base, realizedVol: 0.3, side: "buy" });
    expect(buy.meanPnl - 0.05).toBeCloseTo(-(sell.meanPnl - 0.05), 10);
    expect(buy.split.theta).toBeLessThan(0);
    expect(buy.split.gamma).toBeGreaterThan(0);
  });

  it("split sums to the mean and histogram counts every path", () => {
    const r = simulateMarketMaker(base);
    const s = r.split;
    expect(s.spread + s.theta + s.gamma + s.other).toBeCloseTo(r.meanPnl, 10);
    expect(Math.abs(s.other)).toBeLessThan(Math.abs(s.theta)); // theta/gamma explain most of the book
    expect(histogram(r.pnl).reduce((n, b) => n + b.count, 0)).toBe(2000);
  });

  it("P&L vs realized vol falls through break-even near implied", () => {
    const curve = pnlVsRealizedVol({ ...base, spread: 0 });
    expect(curve).toHaveLength(21);
    expect(curve[0].meanPnl).toBeGreaterThan(0);
    expect(curve[20].meanPnl).toBeLessThan(0);
    expect(Math.abs(curve[10].meanPnl)).toBeLessThan(0.05); // realized 20% = implied 20%
  });
});
