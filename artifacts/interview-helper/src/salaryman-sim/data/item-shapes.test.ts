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

import { describe as d2, it as i2, expect as e2 } from "vitest";
import { packCase as pk } from "./item-shapes";
d2("case pins", () => {
  i2("puts a pinned item where it was put, turned", () => {
    const r = pk(["BAT", "PISTOL"], 10, 6, { BAT: { x: 9, y: 0, turn: true } });
    const bat = r.placed.find((p) => p.name === "BAT")!;
    e2([bat.x, bat.y, bat.w, bat.h]).toEqual([9, 0, 1, 5]);
  });
  i2("ignores a pin that no longer fits", () => {
    const r = pk(["BAT"], 10, 6, { BAT: { x: 8, y: 0, turn: false } });
    e2(r.placed[0].x).toBe(0);
  });
});

import { boardsFor, packCarry } from "./item-shapes";
d2("what you can carry", () => {
  i2("only pockets without a bag: a pistol fits, a bat doesn't", () => {
    const r = packCarry(["VOLT COLA", "BAT", "PISTOL"], boardsFor([]));
    e2(r.boards[0].placed.map((p) => p.name).sort()).toEqual(["PISTOL", "VOLT COLA"]);
    e2(r.over.map((s) => s.name)).toEqual(["BAT"]);
  });
  i2("a briefcase adds 25 and a suitcase 50, and the bags take no space", () => {
    const b = boardsFor(["BRIEFCASE", "SUITCASE"]);
    const r = packCarry(["BRIEFCASE", "SUITCASE", "BAT", "PISTOL"], b);
    e2(r.total).toBe(18 + 35 + 72);
    e2(r.over.length).toBe(0);
    e2(r.boards.flatMap((x) => x.placed).some((p) => p.name === "BRIEFCASE")).toBe(false);
  });
});
