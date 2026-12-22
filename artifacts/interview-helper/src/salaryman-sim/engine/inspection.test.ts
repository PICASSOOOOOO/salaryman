import { describe, expect, it } from "vitest";
import { loadLobbyFloor, loadTowerFloor } from "../content";
import { CORE_BLOCKS, carExit } from "../data/core";
import { hasDoorTile } from "../data/service-rooms";
import { OPEN_TOWER_FLOOR_IDS } from "../data/tower-floors";
import { inspect, reachable } from "./inspection";
import { createWorld } from "./world";

// user, Dec 22: "let us master one building's interior and systems"
describe("the building inspection", () => {
  for (const id of ["01", ...OPEN_TOWER_FLOOR_IDS, "B1", "B2", "B3", "B4", "B5", "B6"]) {
    it(`floor ${id}: everything can be reached and every room entered`, () => {
      const world = createWorld(id === "01" ? loadLobbyFloor() : loadTowerFloor(id).floor);
      const start = id[0] === "B" ? { x: 81, y: 14 } : carExit("E1");
      const found = inspect(world, start);
      expect(found.filter((f) => f.kind !== "pocket")).toEqual([]);
      // the only closed spaces: elevator cars and stair shafts (used from their doors), and in the basements the two
      // empty rooms beside the back strip, kept for the tunnels
      const machine = (x: number, y: number) => CORE_BLOCKS.some((b) => !hasDoorTile(b) && x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1);
      expect(found.filter((f) => !machine(f.x, f.y) && !(id[0] === "B" && f.size! >= 600))).toEqual([]);
      // the service rooms really open
      const seen = reachable(world, start);
      for (const b of CORE_BLOCKS.filter(hasDoorTile)) expect(seen[(b.y1 - 1) * world.floor.width + b.doorX], b.id).toBe(1);
    });
  }
});
