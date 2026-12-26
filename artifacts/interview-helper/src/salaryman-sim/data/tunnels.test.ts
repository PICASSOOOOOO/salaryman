import { describe, expect, it } from "vitest";
import { loadTowerFloor } from "../content";
import { inspect, reachable } from "../engine/inspection";
import { createWorld, isWorldWalkable } from "../engine/world";
import { climb, footOf, HIDDEN, LADDERS, PROWLERS, stashFind, surfaceAt, TUNNEL_FLOOR } from "./tunnels";

describe("the tunnels", () => {
  const w = createWorld(loadTowerFloor(TUNNEL_FLOOR).floor), start = footOf(LADDERS[0]), seen = reachable(w, start);
  it("one connected network: every ladder, stash and person can be reached", () => {
    expect(inspect(w, start)).toEqual([]);
    for (const p of [...LADDERS.map(footOf), ...HIDDEN, ...PROWLERS.flatMap((t) => [...t.route])]) { expect(seen[p.y * w.floor.width + p.x], JSON.stringify(p)).toBe(1); }
  });
  it("every ladder goes up to a real hatch and back down, and its room opens onto the hall", () => {
    for (const l of LADDERS) {
      const up = climb(`ladder-${l.id}`)!, b = createWorld(loadTowerFloor(up.floor).floor);
      expect(b.props.get(`hatch-${l.id}`)?.interaction).toBe("climb"); expect(isWorldWalkable(b, up.at.x, up.at.y)).toBe(true);
      expect(reachable(b, { x: 81, y: 14 })[surfaceAt(l).y * b.floor.width + surfaceAt(l).x], l.id).toBe(1);
      expect(climb(`hatch-${l.id}`)).toEqual({ floor: TUNNEL_FLOOR, at: footOf(l), down: true });
    }
  });
  it("the stashes are worth a look and never a wage", () => {
    let cash = 0, empty = 0; const N = 8 * 200;
    for (let d = 0; d < 200; d++) for (let i = 0; i < 8; i++) { const f = stashFind(`stash-${i}`, d); cash += f.cash; if (!f.cash && !f.item) empty++; }
    expect(cash / 200).toBeGreaterThan(80); expect(cash / 200).toBeLessThan(220); expect(empty / N).toBeLessThan(0.32);
  });
});
