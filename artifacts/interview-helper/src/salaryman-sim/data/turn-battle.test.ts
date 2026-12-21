import { describe, expect, it } from "vitest";
import { foeDamage, foeMove, runOdds, windAfter } from "./turn-battle";

describe("turn battles", () => {
  it("security hits harder, a guard takes most of it", () => {
    expect(foeDamage({ id: "x", npcRole: "security" }, false)).toBe(6);
    expect(foeDamage({ id: "x" }, false)).toBe(3);
    expect(foeDamage({ id: "x", npcRole: "security" }, true)).toBe(1);
  });
  it("a spent fighter breathes, and the breath comes back", () => {
    expect(foeMove({ id: "x", wind: 0.9 }, 0.5)).toBe("breathe");
    expect(windAfter({ id: "x", wind: 0.9 }, "breathe")).toBeCloseTo(0.5);
    expect(windAfter({ id: "x", wind: 0 }, "attack")).toBeCloseTo(0.13);
  });
  it("running is a real chance, never a sure thing", () => {
    expect(runOdds(0, 3, { id: "x" })).toBeCloseTo(0.45);
    expect(runOdds(20, 3, { id: "x" })).toBe(0.85);
    expect(runOdds(0, 0.5, { id: "x", npcRole: "security" })).toBeCloseTo(0.15);
  });
});
