import { describe, expect, it } from "vitest";
import { canConvert, capacityQuarters, heartRow, heartsFor, levelFromXp, xpToNext } from "./progress";

describe("levels and hearts", () => {
  it("each level needs 20% more XP and gives one heart", () => {
    expect(xpToNext(1)).toBe(100);
    expect(xpToNext(2)).toBe(120);
    expect(levelFromXp(0).level).toBe(1);
    expect(levelFromXp(100).level).toBe(2);
    expect(levelFromXp(219).level).toBe(2);
    expect(levelFromXp(220).level).toBe(3);
    expect(heartsFor(7)).toBe(11);
    expect(capacityQuarters(7)).toBe(44);
  });
  it("ten hearts pack into one blue artificial heart, same capacity", () => {
    expect(canConvert(5, 0)).toBe(false);
    expect(canConvert(7, 0)).toBe(true);
    expect(heartRow(7, 1)).toEqual({ blue: 1, red: 1 });
    expect(heartRow(7, 5)).toEqual({ blue: 1, red: 1 });
  });
});
