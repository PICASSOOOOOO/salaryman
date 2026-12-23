import { describe, expect, it } from "vitest";
import { bestSafe, canStore, canTake, HEIST_MIN, heistLoot, SAFE_SIZES, safeCap, wantsSafe } from "./safe";
import { tradeFor, VEND_KING_STOCK } from "./trades";
describe("the office safe", () => {
  it("never moves more than you have, it has, or it can hold", () => {
    expect(canStore(5000, 1200.7, 0, 100_000)).toBe(1200); expect(canStore(5000, 9e9, 99_990, 100_000)).toBe(10); expect(canStore(5, 0, 0, 100_000)).toBe(0); expect(canStore(5, 10, 20_000, 10_000)).toBe(0);
    expect(canTake(500, 120)).toBe(120); expect(canTake(-5, 120)).toBe(0);
  });
  it("draws a crew only when it is worth the drill, about two raids in three", () => {
    expect(wantsSafe("01-66", 5, HEIST_MIN - 1)).toBe(false);
    const n = Array.from({ length: 900 }, (_, h) => wantsSafe("01-66", h, 5000)).filter(Boolean).length;
    expect(n).toBeGreaterThan(500); expect(n).toBeLessThan(700);
  });
  it("a bigger safe holds more, takes longer to drill and loses less", () => {
    for (const k of ["safesm", "safe", "safebig"] as const) for (let h = 0; h < 200; h++) { const l = heistLoot("01-66", h, 10_000, k), [a, b] = SAFE_SIZES[k].loot; expect(l).toBeGreaterThanOrEqual(a * 100); expect(l).toBeLessThanOrEqual(b * 100); }
    expect(SAFE_SIZES.safesm.drillMs).toBeLessThan(SAFE_SIZES.safebig.drillMs);
    const two = [{ type: "safesm" }, { type: "desk" }, { type: "safebig" }];
    expect(bestSafe(two)?.type).toBe("safebig"); expect(safeCap(two)).toBe(510_000);
  });
  it("is sold where the user said: small at VEND KING, big at IRONCLAD", () => {
    expect(VEND_KING_STOCK.some((s) => s.use === "ship:safesm")).toBe(true);
    expect(tradeFor("Tools").stock.some((s) => s.use === "ship:safebig")).toBe(true);
  });
});
