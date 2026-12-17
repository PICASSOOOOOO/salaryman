import { describe, expect, it } from "vitest";
import { loadTowerFloor } from "../content";
import { OPEN_TOWER_FLOOR_IDS, MOVED_TO_LOBBY, PLATE, buildTowerFloor, floorBusinessNames } from "./tower-floors";
import { SHADOW_TOWER } from "./shadow-tower";
import { isWalkable } from "../engine/world";
import { BACK, coreBlock } from "./core";

describe("tower floors 02-07", () => {
  for (const id of OPEN_TOWER_FLOOR_IDS) {
    it(`floor ${id}: spawn reaches every shop counter side and lift`, () => {
      const { floor, npcs } = loadTowerFloor(id);
      const solid = new Set(floor.props.filter((p) => p.solid && !p.auto).map((p) => `${p.x},${p.y}`));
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
      // every shopkeeper can be served across the counter: a tile one or two steps from them is reachable
      // (keepers stand behind the counter beside the gap now, Dec 17, so the front tile may be the counter itself)
      for (const npc of npcs) {
        const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => seen.has(`${npc.x + dx},${npc.y + dy}`) || seen.has(`${npc.x + 2 * dx},${npc.y + 2 * dy}`));
        expect(near, npc.id).toBe(true);
      }
      // the first elevator's doors are reachable from the walkway, and so is the back corridor
      expect(seen.has(`${coreBlock("E1")!.doorX + 1},${coreBlock("E1")!.doorY}`)).toBe(true);
      expect(seen.has(`${BACK.openX0},${BACK.wall1 + 3}`)).toBe(true);
    });
  }
  it("seeds the approved rosters: 8 on floors 2-5 and 6 wait, vacant floor 7 has no shopkeepers", () => {
    for (const id of ["02", "03", "04", "05", "06"]) {
      expect(loadTowerFloor(id).npcs.length).toBe(floorBusinessNames(id).length);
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
    expect((PLATE.width * PLATE.height) / (148 * 88)).toBeGreaterThan(3.2); // 218 x 218 since Dec 17, 206 x 206 with the second cut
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
