import { it, expect } from "vitest";
import { CREW_JOBS, crewOnShift } from "./crews";
import { ROSTER } from "./roster";
it("every crew job has people in its basement department", () => {
  for (const j of CREW_JOBS) expect(ROSTER.some((n) => n.unitId === j.unit)).toBe(true);
});
it("picks the same person for the hour", () => { expect(crewOnShift(["a", "b", "c"], 4)).toBe("b"); expect(crewOnShift([], 1)).toBe(null); });

import { isVitalShop, SUPPLY_UNIT } from "./crews";
it("B4 serves the clinic, pharmacy and food counters", () => {
  expect(isVitalShop("Lumen Care Clinic")).toBe(true); expect(isVitalShop("Tools")).toBe(false);
  expect(ROSTER.some((n) => n.unitId === SUPPLY_UNIT)).toBe(true);
});
