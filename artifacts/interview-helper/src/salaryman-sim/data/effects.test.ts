import { describe, expect, it } from "vitest";
import { CONSUMABLE_REGEN, regenQuarters, regenTotal, heartPoints } from "./effects";
describe("heart points and regeneration", () => {
  it("water gives 12 points a second for 30 seconds", () => {
    expect(regenTotal(CONSUMABLE_REGEN["WATER BOTTLE"])).toBe(360);
    expect(regenQuarters([{ pointsPerSec: 12 }], 30_000)).toBeCloseTo(1.44);
  });
  it("a heart is 1,000 points", () => { expect(heartPoints(4)).toBe(1000); });
});
