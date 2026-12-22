import { beforeEach, describe, expect, it } from "vitest";
import { FOUND, HOLD_FLOORS, clue, goneNow, heldOn, missingCases, statusOf } from "./missing";
const T = Date.UTC(2027, 5, 1, 12), H = 3_600_000;
beforeEach(() => FOUND.clear());
describe("missing persons", () => {
  it("are rare, the same every time, and nobody is taken twice", () => {
    const l = missingCases(T);
    expect(l.length).toBeGreaterThan(25); expect(l.length).toBeLessThan(85);
    expect(new Set(l.map((c) => c.person.id)).size).toBe(l.length);
    expect(missingCases(T + 1)).toEqual(l);
    expect(l.every((c) => c.person.rank !== "owner" && c.person.rank !== "manager" && (HOLD_FLOORS as readonly string[]).includes(c.floorId))).toBe(true);
  });
  it("UMBRA's never come back unless someone finds them; the family's do", () => {
    const l = missingCases(T);
    const u = l.find((c) => c.by === "umbra" && c.end < T)!, f = l.find((c) => c.by === "family" && c.end < T)!;
    expect(statusOf(u, T)).toBe("never"); expect(goneNow(T).has(u.person.id)).toBe(true);
    expect(statusOf(f, T)).toBe("ransomed"); expect(goneNow(T).has(f.person.id)).toBe(false);
    FOUND.add(u.id); expect(goneNow(T).has(u.person.id)).toBe(false);
  });
  it("are held on a floor the clues lead to", () => {
    const c = missingCases(T).find((x) => x.by !== "self")!;
    expect(heldOn(c.floorId, c.start + 40 * H)).not.toBeNull();
    expect(clue(c, c.start + H)).not.toContain(`FLOOR ${c.floorId}`);
    expect(clue(c, c.start + 40 * H)).toContain(`FLOOR ${c.floorId}`);
    FOUND.add(c.id); expect(heldOn(c.floorId, c.start + 40 * H)?.id).not.toBe(c.id);
  });
});
