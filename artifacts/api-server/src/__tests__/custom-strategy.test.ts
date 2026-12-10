import { describe, it, expect } from "vitest";
import {
  parseCustomStrategyParams, evaluateRule, customRulesSignal, shouldExitByRules,
  sizePosition, takeProfitPercentFor, watchlistFor, indicatorValue,
} from "../lib/custom-strategy";
import { STRATEGY_RUNNERS } from "../lib/trading-strategies";
import type { SchwabCandle, SchwabQuote } from "../lib/schwab-api";

function candlesFrom(closes: number[], volume = 1000): SchwabCandle[] {
  return closes.map((close, i) => ({
    open: close, high: close + 0.5, low: close - 0.5, close, volume, datetime: i * 300_000,
  })) as SchwabCandle[];
}
function quote(symbol: string, lastPrice: number): SchwabQuote {
  return { symbol, lastPrice, bidPrice: lastPrice - 0.01, askPrice: lastPrice + 0.01 } as SchwabQuote;
}

const emaCross = {
  watchlist: ["spy", "AAPL", "spy"],
  entry: { match: "all", rules: [{ left: { indicator: "ema", period: 3 }, op: "crosses_above", right: { indicator: "ema", period: 8 } }] },
  exit: { match: "any", rules: [{ left: { indicator: "price" }, op: "<", right: 90 }] },
  dollarsPerTrade: 500,
};

describe("parseCustomStrategyParams", () => {
  it("normalizes and de-duplicates the watchlist", () => {
    const r = parseCustomStrategyParams(emaCross);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.params.watchlist).toEqual(["SPY", "AAPL"]);
  });
  it("rejects unknown indicators, operators and empty rules", () => {
    expect(parseCustomStrategyParams({ entry: { rules: [{ left: { indicator: "magic" }, op: ">", right: 1 }] } }).ok).toBe(false);
    expect(parseCustomStrategyParams({ entry: { rules: [{ left: { indicator: "rsi" }, op: "=>", right: 1 }] } }).ok).toBe(false);
    expect(parseCustomStrategyParams({ entry: { rules: [] } }).ok).toBe(false);
    expect(parseCustomStrategyParams({ watchlist: ["DROP TABLE"], entry: emaCross.entry }).ok).toBe(false);
  });
});

describe("rules", () => {
  it("detects a crossover only on the bar where it happens", () => {
    const falling = Array.from({ length: 20 }, (_, i) => 120 - i);
    const crossed = [...falling, 101, 125];
    const rule = { left: { indicator: "ema" as const, period: 3 }, op: "crosses_above" as const, right: { indicator: "ema" as const, period: 8 } };
    expect(evaluateRule(rule, candlesFrom(falling)).passed).toBe(false);
    expect(evaluateRule(rule, candlesFrom(crossed)).passed).toBe(true);
    expect(evaluateRule(rule, candlesFrom([...crossed, 130])).passed).toBe(false); // already above, no new cross
  });
  it("returns not-enough-data instead of trading on missing indicators", () => {
    const r = evaluateRule({ left: { indicator: "sma", period: 50 }, op: ">", right: 1 }, candlesFrom([1, 2, 3]));
    expect(r.passed).toBe(false);
    expect(r.description).toContain("not enough data");
  });
  it("RSI is high in a steady uptrend", () => {
    const up = candlesFrom(Array.from({ length: 30 }, (_, i) => 100 + i));
    expect(indicatorValue({ indicator: "rsi", period: 14 }, up)).toBeGreaterThan(90);
  });
});

describe("customRulesSignal", () => {
  const crossed = candlesFrom([...Array.from({ length: 20 }, (_, i) => 120 - i), 101, 125]);
  it("BUYs with dollar-based sizing capped by max position", () => {
    const s = customRulesSignal(crossed, quote("SPY", 125), 100_000, emaCross);
    expect(s.action).toBe("BUY");
    expect(s.suggestedQuantity).toBe(4); // $500 / $125
    expect(s.strategyType).toBe("custom_rules");
  });
  it("HOLDs on invalid settings", () => {
    expect(customRulesSignal(crossed, quote("SPY", 125), 100_000, { entry: {} }).action).toBe("HOLD");
  });
  it("is registered in the engine and receives saved parameters", () => {
    const s = STRATEGY_RUNNERS.custom_rules(crossed, quote("SPY", 125), 100_000, undefined, emaCross);
    expect(s.action).toBe("BUY");
  });
});

describe("helpers", () => {
  it("never sizes above the strategy max position", () => {
    expect(sizePosition({ watchlist: [], entry: { match: "all", rules: [] }, quantity: 1000 }, 50, 50_000)).toBe(10);
  });
  it("exit rules, take-profit default and watchlist fallback", () => {
    expect(shouldExitByRules(emaCross, candlesFrom([95, 89])).exit).toBe(true);
    expect(takeProfitPercentFor({})).toBe(2);
    expect(takeProfitPercentFor({ takeProfitPercent: 5 })).toBe(5);
    expect(watchlistFor({})).toBeNull();
  });
});
