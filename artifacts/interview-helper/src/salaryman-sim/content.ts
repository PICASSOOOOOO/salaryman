import floor06 from "./data/floor-06.json";
import tiles from "./data/tiles.json";
import { LOBBY_FLOOR_DATA } from "./data/lobby";
import { SHADOW_TOWER } from "./data/shadow-tower";
import { buildTowerFloor } from "./data/tower-floors";
import { DOCK_FLOOR, buildDockFloor } from "./data/dock";
import { buildBasementFloor, isLowerBasement } from "./data/basements";
import { loadFloor } from "./engine/world";
import type { Floor, FloorData, TileSet } from "./engine/types";

/** The only place that binds JSON content to the engine. */
export const TILESET = tiles as TileSet;
export const FLOORS: Record<string, FloorData> = { [floor06.id]: floor06 as FloorData };
export const START_FLOOR_ID = floor06.id;
export { SHADOW_TOWER };

export function loadStartFloor(): Floor {
  return loadFloor(FLOORS[START_FLOOR_ID], TILESET);
}

export function loadLobbyFloor(): Floor {
  return loadFloor(LOBBY_FLOOR_DATA, TILESET);
}

export function loadTowerFloor(floorId: string) {
  if (floorId === DOCK_FLOOR) { const { data } = buildDockFloor(); return { floor: loadFloor(data, TILESET), data, npcs: [], homes: [] }; }
  if (isLowerBasement(floorId)) { const { data } = buildBasementFloor(floorId); return { floor: loadFloor(data, TILESET), data, npcs: [], homes: [] }; }
  const { data, npcs, homes } = buildTowerFloor(floorId);
  return { floor: loadFloor(data, TILESET), data, npcs, homes };
}
