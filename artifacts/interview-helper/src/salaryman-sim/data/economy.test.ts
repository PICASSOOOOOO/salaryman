import { describe, expect, it } from "vitest";
import { hourlyPay } from "./economy";

describe("pay", () => {
  it("splits a daily wage across 24 hours", () => {
    expect(hourlyPay(48)).toBe(2);
    expect(hourlyPay(50) * 24).toBeCloseTo(50, 10);
  });
});

import { accrueInterest, aprBpsFromScore, splitCharge } from "./economy";

describe("clinic bill and debt", () => {
  it("charges cash, then bank, then debt", () => {
    expect(splitCharge(100, 30, 50)).toEqual({ fromCash: 30, fromBank: 50, toDebt: 20 });
    expect(splitCharge(100, 0, 0)).toEqual({ fromCash: 0, fromBank: 0, toDebt: 100 });
    expect(splitCharge(100, 500, 500)).toEqual({ fromCash: 100, fromBank: 0, toDebt: 0 });
  });
  it("uses the server APR anchors", () => {
    expect(aprBpsFromScore(800)).toBe(800);
    expect(aprBpsFromScore(680)).toBe(1800);
    expect(aprBpsFromScore(400)).toBe(3600);
  });
  it("grows debt over a year at about the APR", () => {
    expect(accrueInterest(1000, 1800, 365 * 24)).toBeGreaterThan(1180);
    expect(accrueInterest(0, 1800, 10)).toBe(0);
  });
});

describe("pass out lock", () => {
  it("counts down 15 minutes and then ends", async () => {
    const { PASS_OUT_LOCK_MS, lockRemainingMs } = await import("./economy");
    expect(PASS_OUT_LOCK_MS).toBe(900000);
    expect(lockRemainingMs(1000 + PASS_OUT_LOCK_MS, 1000)).toBe(PASS_OUT_LOCK_MS);
    expect(lockRemainingMs(1000, 5000)).toBe(0);
    expect(lockRemainingMs(null, 5000)).toBe(0);
  });
});
