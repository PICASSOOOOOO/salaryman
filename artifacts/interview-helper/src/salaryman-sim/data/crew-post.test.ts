import { describe, expect, it } from "vitest";
import { crewHours, crewWage } from "./crew-post";
import { crewOpenings } from "./upkeep";
import { LABOR_LIMIT_FROM } from "./workforce";
describe("crew posts", () => {
  it("pays more and counts on a crew", () => {
    expect(crewWage(100, true)).toBe(125);
    expect(crewWage(100, false)).toBe(100);
    expect(crewHours(12, true)).toBeCloseTo(0.6);
  });
  it("openings pile up once labor is finite", () => {
    const later = crewOpenings(LABOR_LIMIT_FROM + 120).length;
    expect(later).toBeGreaterThanOrEqual(crewOpenings(LABOR_LIMIT_FROM).length);
  });
});
