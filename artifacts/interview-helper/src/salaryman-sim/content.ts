import floor06 from "./data/floor-06.json";
import tiles from "./data/tiles.json";
import { LOBBY_FLOOR_DATA } from "./data/lobby";
import { SHADOW_TOWER } from "./data/shadow-tower";
import { buildTowerFloor } from "./data/tower-floors";
import { DOCK_FLOOR, buildDockFloor } from "./data/dock";
import { buildBasementFloor, isLowerBasement } from "./data/basements";
import { TUNNEL_FLOOR, buildTunnelFloor, withHatches } from "./data/tunnels";
import { withServiceRooms } from "./data/service-rooms";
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

const LOBBY_DATA = withServiceRooms(LOBBY_FLOOR_DATA);
export function loadLobbyFloor(): Floor {
  return loadFloor(LOBBY_DATA, TILESET);
}

export function loadTowerFloor(floorId: string) {
  if (floorId === TUNNEL_FLOOR) { const { data } = buildTunnelFloor(); return { floor: loadFloor(data, TILESET), data, npcs: [], homes: [] }; }
  if (floorId === DOCK_FLOOR) { const data = withHatches(floorId, withServiceRooms(buildDockFloor().data)); return { floor: loadFloor(data, TILESET), data, npcs: [], homes: [] }; }
  if (isLowerBasement(floorId)) { const data = withHatches(floorId, withServiceRooms(buildBasementFloor(floorId).data)); return { floor: loadFloor(data, TILESET), data, npcs: [], homes: [] }; }
  const { data: raw, npcs, homes } = buildTowerFloor(floorId);
  const data = withServiceRooms(raw);
  return { floor: loadFloor(data, TILESET), data, npcs, homes };
}
