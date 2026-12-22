import { describe, expect, it } from "vitest";
import { ECONOMY_START_DAY, OUTSIDE_TRADE_FIAT, TARGET_MARGIN, balancedRentFactor, btcFiat, inflation, macro, pabloBooks, priceIndex } from "./pablo-corp";

describe("money around us", () => {
  it("is deterministic, bounded, and inflates", () => {
    expect(btcFiat(200)).toBe(btcFiat(200));
    for (let d = 0; d < 400; d += 20) { expect(btcFiat(d)).toBeGreaterThan(30_000); expect(btcFiat(d)).toBeLessThan(300_000); }
    expect(inflation(365 + ECONOMY_START_DAY)).toBeGreaterThan(1.1); expect(inflation(ECONOMY_START_DAY)).toBe(1);
    expect(priceIndex(300)).not.toBe(inflation(300));
    expect(macro(Date.UTC(2026, 11, 16)).day).toBeGreaterThan(300);
  });
});
describe("Pablo Corp books", () => {
  it("adds up and books a positive net profit every day, at a rent level residents can afford", () => {
    expect(OUTSIDE_TRADE_FIAT).toBeGreaterThan(0);
    for (let day = 300; day < 700; day += 7) {
      const f = balancedRentFactor(day);
      expect(f, `day ${day}`).not.toBeNull();
      const b = pabloBooks(day, f!);
      expect(b.netProfit).toBeGreaterThan(0);
      expect(b.margin).toBeGreaterThanOrEqual(TARGET_MARGIN - 0.001);
      const rev = b.revenue;
      expect(rev.agents).toBeGreaterThan(0);
      expect(Math.abs(b.totalRevenue - (rev.residentialRent + rev.commercialRent + rev.services + rev.patrons + rev.bankFees + rev.agents + rev.outsideTrade))).toBeLessThanOrEqual(2);
    }
  });
  it("moves with prices: dearer days cost more and earn more", () => {
    const low = pabloBooks(0), high = pabloBooks(600);
    expect(high.costs.wages).toBeGreaterThan(low.costs.wages);
    expect(high.totalRevenue).toBeGreaterThan(low.totalRevenue);
  });
});
