import { describe, expect, it } from "vitest";
import { ROSTER } from "./roster";
import { assaultFine, defenders, standsBy } from "./assault";

describe("assault", () => {
  it("fines rise and cap", () => {
    expect(assaultFine(1)).toBe(1500);
    expect(assaultFine(2)).toBe(2500);
    expect(assaultFine(20)).toBe(6000);
  });
  it("the victim's unit-mates step in, strangers far away do not", () => {
    const v = ROSTER.find((p) => ROSTER.filter((q) => q.unitId === p.unitId).length > 2)!;
    const mates = ROSTER.filter((q) => q.unitId === v.unitId && q.id !== v.id);
    const stranger = ROSTER.find((q) => !standsBy(q.id, v.id) && q.id !== v.id)!;
    expect(standsBy(mates[0].id, v.id)).toBe(true);
    const bodies = [
      { id: mates[0].id, x: 3, y: 0 },
      { id: mates[1].id, x: 40, y: 0 },
      { id: stranger.id, x: 1, y: 0 },
    ];
    expect(defenders(v.id, bodies, 0, 0)).toEqual([mates[0].id]);
  });
});
