import { describe, expect, it } from "vitest";
import { canStore, canTake, HEIST_MIN, heistLoot, SAFE_CAP, wantsSafe } from "./safe";
describe("the office safe", () => {
  it("never moves more than you have, it has, or it can hold", () => {
    expect(canStore(5000, 1200.7, 0)).toBe(1200); expect(canStore(5000, 9e9, SAFE_CAP - 10)).toBe(10); expect(canStore(5, 0, 0)).toBe(0);
    expect(canTake(500, 120)).toBe(120); expect(canTake(-5, 120)).toBe(0);
  });
  it("draws a crew only when it is worth the drill, about two raids in three", () => {
    expect(wantsSafe("01-66", 5, HEIST_MIN - 1)).toBe(false);
    const n = Array.from({ length: 900 }, (_, h) => wantsSafe("01-66", h, 5000)).filter(Boolean).length;
    expect(n).toBeGreaterThan(500); expect(n).toBeLessThan(700);
  });
  it("never empties it, and the same hour takes the same amount", () => {
    for (let h = 0; h < 200; h++) { const l = heistLoot("01-66", h, 10_000); expect(l).toBeGreaterThanOrEqual(4000); expect(l).toBeLessThanOrEqual(7000); expect(heistLoot("01-66", h, 10_000)).toBe(l); }
  });
});
