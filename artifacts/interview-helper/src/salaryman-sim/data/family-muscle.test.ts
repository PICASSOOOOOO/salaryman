import { describe, expect, it } from "vitest";
import { canHireMuscle, daysDue, heelSpot, DAY_MS } from "./family-muscle";

describe("family muscle", () => {
  it("only for associates and better", () => { expect(canHireMuscle(34)).toBe(false); expect(canHireMuscle(35)).toBe(true); });
  it("fees fall due by the day", () => {
    const b = { hiredAt: 0, paidThrough: DAY_MS };
    expect(daysDue(b, DAY_MS - 1)).toBe(0);
    expect(daysDue(b, DAY_MS)).toBe(1);
    expect(daysDue(b, DAY_MS * 2.5)).toBe(2);
  });
  it("stands behind you", () => { expect(heelSpot({ x: 10, y: 10, facing: "n" })).toEqual({ x: 11, y: 12 }); });
});
import { doorPost, turnsAway } from "./family-muscle";
describe("door guard", () => {
  it("stands outside, beside the doorway", () => { expect(doorPost({ x: 50, y: 20 }, "e")).toEqual({ x: 52, y: 22 }); });
  it("turns away thieves and the hostile", () => {
    expect(turnsAway({ lifeSig: "camp:thief" }, "p")).toBe(true);
    expect(turnsAway({ hostileTo: "p" }, "p")).toBe(true);
    expect(turnsAway({ lifeSig: "shop" }, "p")).toBe(false);
  });
});
