import { describe, expect, it } from "vitest";
import { heartPrice, canConvert, capacityQuarters, heartRow, heartsFor, levelFromXp, xpToNext } from "./progress";

describe("levels and hearts", () => {
  it("each level needs 30% more XP and gives one heart", () => {
    expect(xpToNext(1)).toBe(400);
    expect(xpToNext(2)).toBe(520);
    expect(levelFromXp(0).level).toBe(1);
    expect(levelFromXp(400).level).toBe(2);
    expect(levelFromXp(919).level).toBe(2);
    expect(levelFromXp(920).level).toBe(3);
    expect(heartPrice(0)).toBe(50_000);
    expect(heartPrice(-40)).toBe(50_000);
    expect(heartPrice(30)).toBe(40_000);
    expect(heartPrice(90)).toBe(30_000);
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
