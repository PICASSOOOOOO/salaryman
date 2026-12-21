import { describe, it, expect } from "vitest";
import { packCase, shapeOf, CASE_COLS, CASE_ROWS } from "./item-shapes";

describe("case board", () => {
  it("gives weapons real footprints", () => {
    expect(shapeOf("PISTOL")).toMatchObject({ w: 3, h: 2, sprite: "pistol" });
    expect(shapeOf("BAT")).toMatchObject({ w: 5, h: 1 });
    expect(shapeOf("VOLT COLA")).toMatchObject({ w: 1, h: 1, sprite: "can" });
    expect(shapeOf("KICKSTART CAN COFFEE").sprite).toBe("can");
  });
  it("packs without overlap and stacks identical items", () => {
    const bag = ["BAT", "KNIFE", "VOLT COLA", "VOLT COLA", "BRIEFCASE", "CLEARLINE WATER", "LOCKPICK"];
    const { placed, over } = packCase(bag);
    expect(over).toHaveLength(0);
    expect(placed.find((p) => p.name === "VOLT COLA")!.count).toBe(2);
    const seen = new Set<string>();
    for (const p of placed) for (let y = p.y; y < p.y + p.h; y++) for (let x = p.x; x < p.x + p.w; x++) {
      expect(x < CASE_COLS && y < CASE_ROWS).toBe(true);
      expect(seen.has(`${x},${y}`)).toBe(false); seen.add(`${x},${y}`);
    }
  });
  it("sends what doesn't fit to the overflow", () => {
    const bag = Array.from({ length: 8 }, (_, i) => `CRATE FOR SHOP ${i}`);
    const { over } = packCase(bag);
    expect(over.length).toBeGreaterThan(0);
  });
});
