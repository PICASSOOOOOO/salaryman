import { describe, expect, it } from "vitest";
import { canLift, liftAmount, reportOutcome, LIFT_COOLDOWN_MS } from "./theft";

describe("wallet lifting", () => {
  it("takes a small share, between ƒ5 and ƒ200", () => {
    expect(liftAmount(30)).toBe(5);
    expect(liftAmount(1000)).toBe(80);
    expect(liftAmount(60000)).toBe(200);
  });
  it("strikes at most once an hour", () => {
    const t = { at: 0, amount: 10, thiefId: "x", thiefName: "X", settled: false };
    expect(canLift(t, LIFT_COOLDOWN_MS - 1)).toBe(false);
    expect(canLift(t, LIFT_COOLDOWN_MS)).toBe(true);
  });
  it("security returns the money only within the hour and while he is still here", () => {
    const t = { at: 1000, amount: 40, thiefId: "x", thiefName: "Dax", settled: false };
    expect(reportOutcome(t, 2000, true).refund).toBe(40);
    expect(reportOutcome(t, 2000, false).refund).toBe(0);
    expect(reportOutcome(t, 1000 + 2 * LIFT_COOLDOWN_MS, true).refund).toBe(0);
    expect(reportOutcome({ ...t, settled: true }, 2000, true).refund).toBe(0);
  });
});
