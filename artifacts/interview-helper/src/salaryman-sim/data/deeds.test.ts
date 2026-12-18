import { describe, expect, it } from "vitest";
import { deedDisp, deedLine, knows, newlyHeard, spread, type Deed } from "./deeds";
import { ROSTER } from "./roster";

const a = ROSTER.find((x) => ROSTER.filter((n) => n.unitId === x.unitId).length > 2)!, b = ROSTER.find((n) => n.unitId === a.unitId && n.id !== a.id)!, far = ROSTER.find((n) => n.unitId !== a.unitId)!;
const t0 = 1_800_000_000_000;
const theft: Deed = { id: "x1", kind: "theft", victim: a.id, victimName: a.name, at: t0, seen: true };

describe("consequences", () => {
  it("the victim and their coworkers know at once", () => {
    expect(knows(a.id, theft, t0)).toBe(true);
    expect(knows(b.id, theft, t0)).toBe(true);
  });
  it("the rest of the tower hears over a day", () => {
    expect(spread(theft, t0)).toBe(0);
    expect(spread(theft, t0 + 24 * 3600e3)).toBe(1);
    expect(knows(far.id, theft, t0 + 25 * 3600e3)).toBe(true);
    const heard = ROSTER.filter((n) => knows(n.id, theft, t0 + 6 * 3600e3)).length;
    expect(heard).toBeGreaterThan(ROSTER.length * 0.15);
    expect(heard).toBeLessThan(ROSTER.length * 0.45);
  });
  it("the close take it harder, and they say so once", () => {
    expect(deedDisp(a.id, theft)).toBeLessThan(deedDisp(far.id, theft));
    expect(deedLine(a.id, theft)).toMatch(/pockets/);
    expect(newlyHeard(a.id, [theft], [], t0)).toHaveLength(1);
    expect(newlyHeard(a.id, [theft], ["deed:x1"], t0)).toHaveLength(0);
  });
  it("a killing is never forgiven quietly", () => {
    const k: Deed = { id: "k1", kind: "killed", victim: a.id, victimName: a.name, at: t0, seen: true };
    expect(deedDisp(b.id, k)).toBeLessThanOrEqual(-50);
    expect(deedLine(far.id, k)).toMatch(/killed/);
  });
});
