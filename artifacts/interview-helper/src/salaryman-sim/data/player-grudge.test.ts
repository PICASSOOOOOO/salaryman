import { describe, expect, it } from "vitest";
import { grudgeMove } from "./player-grudge";

describe("player grudges", () => {
  it("only people who dislike you say anything", () => {
    expect(grudgeMove("a", 0, 0.5, 1, false)).toBeNull();
    expect(grudgeMove("a", -20, 0.5, 1, false)?.squareUp).toBe(false);
  });
  it("squaring up is rare and rarer with a friend there", () => {
    let alone = 0, calmed = 0;
    for (let h = 0; h < 4000; h++) { if (grudgeMove("p", -70, 0.4, h, false)?.squareUp) alone++; if (grudgeMove("p", -70, 0.4, h, true)?.squareUp) calmed++; }
    expect(alone / 4000).toBeGreaterThan(0.1); expect(alone / 4000).toBeLessThan(0.3);
    expect(calmed).toBeLessThan(alone);
  });
});
