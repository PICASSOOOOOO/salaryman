import { describe, expect, it } from "vitest";
import { campCount, floorCamps, campPeople, guardOdds, neglectDays, pabloHold, thiefCount } from "./decay";
describe("decay", () => {
  it("no camps while cared for, more as care falls and days pass", () => {
    expect(campCount(0.9, 0)).toBe(0);
    expect(campCount(0.6, 0)).toBe(2);
    expect(campCount(0.4, 3)).toBe(7);
    expect(campCount(0.1, 7)).toBe(8);
  });
  it("neglect counts days in a row", () => {
    expect(neglectDays(10, (d) => (d >= 8 ? 0.4 : 0.9))).toBe(3);
  });
  it("camps spread up the vacant floors", () => {
    expect(floorCamps("01", 8)).toBe(8);
    expect(floorCamps("02", 8)).toBe(5);
    expect(floorCamps("04", 8)).toBe(1);
    expect(floorCamps("12", 8)).toBe(0);
  });
  it("thieves and security", () => {
    expect(thiefCount(5)).toBe(2);
    expect(guardOdds(0)).toBe(1);
    expect(guardOdds(8)).toBeCloseTo(0.25);
    expect(pabloHold(0.4)).toBe("BROKEN");
    expect(campPeople(0).length).toBeGreaterThanOrEqual(2);
  });
});
