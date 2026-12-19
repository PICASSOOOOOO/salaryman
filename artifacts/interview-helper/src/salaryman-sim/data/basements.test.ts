import { describe, expect, it } from "vitest";
import { BASEMENT_PLAN, LOWER_BASEMENTS, basementRooms, buildBasementFloor, unitRooms } from "./basements";
import { ROSTER } from "./roster";

describe("lower basements", () => {
  it("every floor builds with sixteen rooms, square rows and its units staffed in the roster", () => {
    for (const id of LOWER_BASEMENTS) {
      const { data } = buildBasementFloor(id);
      expect(basementRooms(id)).toHaveLength(16);
      expect(new Set(data.rows.map((r) => r.length)).size).toBe(1);
      expect(data.props.length).toBeGreaterThan(60);
      for (const u of BASEMENT_PLAN[id].units) {
        expect(ROSTER.some((n) => n.unitId === u)).toBe(true);
        expect(unitRooms(id, u).length).toBeGreaterThan(0);
      }
      // props stand on open ground, never in a wall
      for (const p of data.props) if (p.solid && !/^(lift|stairs|door)-/.test(p.id)) expect(data.rows[p.y]?.[p.x]).not.toBe("#");
    }
  });
});
