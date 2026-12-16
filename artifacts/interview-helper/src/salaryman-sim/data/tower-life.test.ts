import { describe, expect, it } from "vitest";
import { ROSTER, staffOf } from "./roster";
import { isWorking } from "./lives";
import { couriers, crewOnShift, floorLife, offDuty, onBreak, shiftChange, tiredness } from "./tower-life";

const at = (h: number, m = 30) => new Date(2026, 11, 17, h, m);
const unitWithCrew = [...new Set(ROSTER.map((n) => n.unitId))].find((u) => staffOf(u).length >= 5)!;

describe("tower life", () => {
  it("only puts working people behind the counter", () => {
    for (const h of [3, 10, 18]) for (const n of crewOnShift(unitWithCrew, h)) expect(isWorking(n, h)).toBe(true);
  });
  it("walks people in and out only during a shift change", () => {
    expect(shiftChange(unitWithCrew, 10, 5)).toEqual({ arriving: [], leaving: [] });
    const all = [0, 8, 16].map((h) => shiftChange(unitWithCrew, h, 3));
    expect(all.some((c) => c.arriving.length + c.leaving.length > 0)).toBe(true);
  });
  it("gets tired through a shift and breaks for ten minutes at most", () => {
    const n = ROSTER.find((p) => isWorking(p, 9) && isWorking(p, 15))!;
    expect(tiredness(n, 9)).toBeLessThan(tiredness(n, 15));
    let breaks = 0;
    for (let m = 0; m < 60; m += 1) if (onBreak(n, 15, m)) breaks += 1;
    expect(breaks === 0 || breaks === 10).toBe(true);
  });
  it("sends off-duty people who are awake, and couriers only early in the hour", () => {
    for (const n of offDuty(14)) expect(isWorking(n, 14)).toBe(false);
    expect(couriers(10, 30)).toEqual([]);
  });
  it("never lists a person twice", () => {
    const shops = [...new Set(ROSTER.map((n) => n.unitId))].slice(0, 20);
    for (const h of [0, 8, 13, 16, 22]) {
      const ids = floorLife(shops, at(h, 2)).map((p) => p.person.id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });
});
