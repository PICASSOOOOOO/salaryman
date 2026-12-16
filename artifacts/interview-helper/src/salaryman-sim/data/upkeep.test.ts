import { describe, expect, it } from "vitest";
import { brightness, careAt, careFromBacklog, crewSize, neonLevel, ordersPerDay } from "./upkeep";

describe("upkeep", () => {
  it("has a big enough crew to keep up with the work orders when everyone is in", () => {
    expect(crewSize).toBeGreaterThan(30);
    expect(crewSize * 5.6).toBeGreaterThan(ordersPerDay(0));
  });
  it("is deterministic and stays between 0 and 1 across a year", () => {
    for (let d = 0; d < 400; d += 25) { const c = careAt(d); expect(c).toBeGreaterThan(0); expect(c).toBeLessThanOrEqual(1); expect(careAt(d)).toBe(c); }
  });
  it("the building is usually well kept, and players' work helps", () => {
    expect(careAt(100)).toBeGreaterThan(0.6);
    expect(careAt(100, 500)).toBeGreaterThanOrEqual(careAt(100));
  });
  it("more backlog means less care, dimmer lights and louder neon", () => {
    expect(careFromBacklog(0, 10)).toBe(1);
    expect(careFromBacklog(2000, 10)).toBeLessThan(careFromBacklog(200, 10));
    expect(neonLevel(1)).toBe(0);
    expect(neonLevel(0.3)).toBeGreaterThan(neonLevel(0.7));
    expect(brightness(0.2)).toBeLessThan(brightness(0.9));
    expect(brightness(1)).toBe(1);
  });
});
