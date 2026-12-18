import { describe, expect, it } from "vitest";
import { leakingPipes, LEAK_DEBT, BULB_DEBT } from "./labor";
describe("water crew", () => {
  it("leaks follow neglect, more on a detail", () => {
    expect(leakingPipes(1, false)).toBe(0);
    expect(leakingPipes(1, true)).toBe(3);
    expect(leakingPipes(0.5, false)).toBe(3);
  });
  it("wet work pays more than a bulb", () => expect(LEAK_DEBT).toBeGreaterThan(BULB_DEBT));
});
import { taggedWalls } from "./labor";
describe("painting crew", () => {
  it("tags follow neglect", () => { expect(taggedWalls(1, false)).toBe(0); expect(taggedWalls(0.5, true)).toBe(9); });
});
import { crateFor, crateBrand } from "./labor";
describe("moving crew", () => {
  it("crates carry their shop", () => { expect(crateBrand(crateFor("HAUS NOIR"))).toBe("HAUS NOIR"); expect(crateBrand("WATER BOTTLE")).toBeNull(); });
});
import { faultedPanels } from "./labor";
describe("elevator crew", () => { it("panels fault with neglect", () => { expect(faultedPanels(1, false)).toBe(0); expect(faultedPanels(0, true)).toBe(7); }); });

import { isKept } from "./world-items";
describe("crew jobs are shared floor items", () => {
  it("keeps leaks, tags and lift panels", () => {
    for (const id of ["leak-floor-01-3-4", "tag-floor-01-3-4", "liftpanel-floor-01-3-4"]) expect(isKept({ id, kind: "item", sprite: "x", x: 0, y: 0, solid: false })).toBe(true);
  });
});
