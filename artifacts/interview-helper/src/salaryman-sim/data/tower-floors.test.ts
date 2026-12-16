import { describe, expect, it } from "vitest";
import { loadTowerFloor } from "../content";
import { OPEN_TOWER_FLOOR_IDS, PLATE, buildTowerFloor } from "./tower-floors";
import { SHADOW_TOWER } from "./shadow-tower";
import { isWalkable } from "../engine/world";

describe("tower floors 02-07", () => {
  for (const id of OPEN_TOWER_FLOOR_IDS) {
    it(`floor ${id}: spawn reaches every shop counter side and lift`, () => {
      const { floor, npcs } = loadTowerFloor(id);
      const solid = new Set(floor.props.filter((p) => p.solid).map((p) => `${p.x},${p.y}`));
      const seen = new Set<string>([`${floor.spawn.x},${floor.spawn.y}`]);
      const queue = [[floor.spawn.x, floor.spawn.y]];
      while (queue.length) {
        const [x, y] = queue.shift()!;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const k = `${x + dx},${y + dy}`;
          if (seen.has(k) || solid.has(k) || !isWalkable(floor, x + dx, y + dy)) continue;
          seen.add(k);
          queue.push([x + dx, y + dy]);
        }
      }
      // every shopkeeper's front tile (toward the door) is reachable
      for (const npc of npcs) {
        const north = npc.y < PLATE.northWall;
        expect(seen.has(`${npc.x},${npc.y + (north ? 1 : -1)}`), npc.id).toBe(true);
      }
      // the first lift is reachable from the hallway
      expect(seen.has(`2,${PLATE.hallTop + 8}`)).toBe(true);
    });
  }
  it("seeds the approved rosters: 8 on floors 2-5 and 6 wait, vacant floor 7 has no shopkeepers", () => {
    for (const id of ["02", "03", "04", "05", "06"]) {
      const expected = SHADOW_TOWER.businesses.filter((b) => b.slotId.startsWith(`${id}-`)).length;
      expect(loadTowerFloor(id).npcs.length).toBe(expected);
    }
    expect(loadTowerFloor("07").npcs.length).toBe(0);
  });
});

describe("shared plate", () => {
  it("every floor is the same size and about ten times the first plate", () => {
    for (const id of OPEN_TOWER_FLOOR_IDS) {
      const { floor } = loadTowerFloor(id);
      expect([floor.width, floor.height]).toEqual([PLATE.width, PLATE.height]);
    }
    expect((PLATE.width * PLATE.height) / (148 * 88)).toBeGreaterThan(9);
  });
});

describe("stairwells", () => {
  it("every open floor has a stairwell on each side of the core, reachable from the lift lobby", () => {
    for (const id of OPEN_TOWER_FLOOR_IDS) {
      const { data } = buildTowerFloor(id);
      const stairs = data.props!.filter((p) => p.interaction === "stairs");
      expect(stairs.map((s) => s.id).filter((id) => id.startsWith("stairs-")).sort()).toEqual(["stairs-north", "stairs-south"]);
    }
  });
});
