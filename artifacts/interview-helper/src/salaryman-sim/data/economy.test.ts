import { describe, expect, it } from "vitest";
import { hourlyPay } from "./economy";

describe("pay", () => {
  it("splits a daily wage across 24 hours", () => {
    expect(hourlyPay(48)).toBe(2);
    expect(hourlyPay(50) * 24).toBeCloseTo(50, 10);
  });
});
