import type { Entity, Floor, FloorData, NpcRole, Seat, SeatKind, SimProp, TileDef, TileSet, World } from "./types";

const DIRS: ReadonlyArray<readonly [number, number]> = [[0, -1], [1, 0], [0, 1], [-1, 0]];

export function seatKey(x: number, y: number): string {
  return `${x},${y}`;
}

/** Build a runtime floor from JSON content. Throws on malformed data. */
export function loadFloor(data: FloorData, tiles: TileSet): Floor {
  const height = data.rows.length;
  const width = data.rows[0]?.length ?? 0;
  if (!height || !width) throw new Error(`Floor ${data.id} is empty`);
  const cells: string[] = [];
  data.rows.forEach((row, y) => {
    if (row.length !== width) throw new Error(`Floor ${data.id} row ${y} is ${row.length} wide, expected ${width}`);
    for (const key of row) {
      if (!tiles[key]) throw new Error(`Floor ${data.id} uses unknown tile "${key}" on row ${y}`);
      cells.push(key);
    }
  });

  const props = (data.props ?? []).map((prop) => ({ ...prop }));
  const propIds = new Set<string>();
  props.forEach((prop) => {
    if (propIds.has(prop.id)) throw new Error(`Floor ${data.id} has duplicate prop id "${prop.id}"`);
    propIds.add(prop.id);
    if (prop.x < 0 || prop.y < 0 || prop.x >= width || prop.y >= height) {
      throw new Error(`Floor ${data.id} prop "${prop.id}" is outside the map`);
    }
  });
  const floor: Floor = {
    id: data.id,
    label: data.label,
    width,
    height,
    cells,
    tiles,
    rooms: data.rooms,
    spawn: { ...data.spawn },
    seats: new Map(),
    props,
  };

  // A chair next to a desk is a workstation; next to a table it's a meeting seat.
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (tileAt(floor, x, y)?.kind !== "chair") continue;
      let kind: SeatKind | null = null;
      for (const [dx, dy] of DIRS) {
        const neighbor = tileAt(floor, x + dx, y + dy)?.kind;
        if (neighbor === "desk") kind = "desk";
        else if (neighbor === "table" && kind === null) kind = "meeting";
      }
      const seat: Seat = { id: `seat-${x}-${y}`, x, y, kind: kind ?? "meeting" };
      floor.seats.set(seatKey(x, y), seat);
    }
  }

  for (const rest of data.restSeats ?? []) {
    floor.seats.set(seatKey(rest.x, rest.y), { id: `rest-${rest.x}-${rest.y}`, x: rest.x, y: rest.y, kind: "rest" });
  }

  if (!isWalkable(floor, floor.spawn.x, floor.spawn.y)
    || floor.props.some((prop) => prop.solid && prop.x === floor.spawn.x && prop.y === floor.spawn.y)) {
    throw new Error(`Floor ${data.id} spawn is not walkable`);
  }
  return floor;
}

export function tileAt(floor: Floor, x: number, y: number): TileDef | undefined {
  if (x < 0 || y < 0 || x >= floor.width || y >= floor.height) return undefined;
  return floor.tiles[floor.cells[y * floor.width + x]];
}

export type Surface = "tile" | "carpet" | "metal";

/** What the ground is made of at a tile: lifts are metal, room interiors carpet, halls tile. */
export function surfaceAt(floor: Floor, x: number, y: number): Surface {
  const kind = tileAt(floor, x, y)?.kind;
  if (kind === "elevator" || kind === "service_elevator") return "metal";
  for (const room of floor.rooms) {
    const [rx, ry, rw, rh] = room.rect;
    if (x >= rx && y >= ry && x < rx + rw && y < ry + rh) return "carpet";
  }
  return "tile";
}

export function isWalkable(floor: Floor, x: number, y: number): boolean {
  const tile = tileAt(floor, x, y);
  return tile !== undefined && !tile.solid;
}

/** How many extra tiles a wide prop blocks on each side of its centre tile (its model is wider than one tile). */
export function propHalfWidth(sprite: string): number {
  if (sprite.startsWith("reception")) return 3;
  if (sprite.startsWith("planter")) return 2;
  if (sprite.startsWith("bench") || sprite.startsWith("sofa") || sprite.startsWith("desk") || sprite.startsWith("car")) return 1;
  return 0;
}

/**
 * Solid props as a grid, rebuilt at most once per tick (or when props are added or removed, or a door toggles):
 * collision checks were looping over every prop on the floor, thousands of times per path search.
 */
const SOLID_CACHE = new WeakMap<World, { tick: number; size: number; grid: Uint8Array }>();
export function invalidateCollision(world: World): void { SOLID_CACHE.delete(world); }
export function solidGrid(world: World): Uint8Array {
  const c = SOLID_CACHE.get(world);
  if (c && c.tick === world.tick && c.size === world.props.size) return c.grid;
  const { width, height } = world.floor;
  const grid = new Uint8Array(width * height);
  const mark = (x: number, y: number) => { if (x >= 0 && y >= 0 && x < width && y < height) grid[y * width + x] = 1; };
  for (const prop of world.props.values()) {
    if (!prop.solid) continue;
    // wall benches run north-south along the walkway wall; everything else that is wide runs east-west
    const hw = propHalfWidth(prop.sprite);
    if (prop.sprite === "bench-west" || prop.sprite === "bench-east" || prop.face === "e" || prop.face === "w") { for (let d = -hw; d <= hw; d += 1) mark(prop.x, prop.y + d); }
    else for (let d = -hw; d <= hw; d += 1) mark(prop.x + d, prop.y);
  }
  SOLID_CACHE.set(world, { tick: world.tick, size: world.props.size, grid });
  return grid;
}

/** World-level collision includes solid props and other living entities. */
export function isWorldWalkable(world: World, x: number, y: number, entityId?: string): boolean {
  if (!isWalkable(world.floor, x, y)) return false;
  if (solidGrid(world)[y * world.floor.width + x]) return false;
  const mover = entityId ? world.entities.get(entityId) : undefined;
  for (const entity of world.entities.values()) {
    if (entity.id !== entityId && entity.x === x && entity.y === y) {
      // people make way for you (user, Dec 17: "I can't leave the clinic because someone is blocking"): the player
      // squeezes past anyone who is not squaring up to them, so nobody can wall a doorway shut
      if (mover?.kind === "player" && entity.kind === "npc" && entity.hostileTo !== entityId) continue;
      // tower crew squeeze past the keeper at the counter gap (their only way in and out from behind the counter)
      if (entity.yields && entityId?.startsWith("life:")) continue;
      return false;
    }
  }
  return true;
}

export function seatAt(floor: Floor, x: number, y: number): Seat | undefined {
  return floor.seats.get(seatKey(x, y));
}

export function roomAt(floor: Floor, x: number, y: number): string | null {
  for (const room of floor.rooms) {
    const [rx, ry, rw, rh] = room.rect;
    if (x >= rx && y >= ry && x < rx + rw && y < ry + rh) return room.id;
  }
  return null;
}

export function createPlayer(id: string, x: number, y: number): Entity {
  return {
    id,
    kind: "player",
    x,
    y,
    facing: "s",
    pose: "stand",
    seatId: null,
    activity: "idle",
    moveCooldown: 0,
    wasMoving: false,
    running: false,
    sneaking: false,
    jumpTicks: 0,
    kneeling: false,
    knockTicks: 0,
  };
}

export function idHash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967296;
}

/** Step-time multipliers from brisk and young to slow and old. People mostly stroll at work. */
const NPC_PACES = [1.7, 2.0, 2.4, 2.9, 3.6] as const;

export function npcPace(id: string): number {
  return NPC_PACES[Math.floor(idHash(id) * NPC_PACES.length)];
}

/** How long an NPC lingers at a stop: 2 to 8 seconds, different for each person. */
export function npcLingerTicks(id: string, visit: number): number {
  // people stop to do something at each stop (a task, a chat, a look at a panel): 8 to 40 seconds, not a quick turn
  return Math.round(480 + idHash(`${id}:${visit}`) * 1920);
}

export function createNpc(
  id: string,
  displayName: string,
  npcRole: NpcRole,
  x: number,
  y: number,
  waypoints: Array<{ x: number; y: number }>,
): Entity {
  return {
    id,
    kind: "npc",
    displayName,
    npcRole,
    pace: npcPace(id),
    x,
    y,
    facing: "s",
    pose: "stand",
    seatId: null,
    activity: "idle",
    moveCooldown: 0,
    wasMoving: false,
    running: false,
    sneaking: false,
    jumpTicks: 0,
    kneeling: false,
    knockTicks: 0,
    npcWaypoints: waypoints.map(({ x: wx, y: wy }) => ({ x: wx, y: wy })),
    npcWaypointIndex: 0,
    npcPath: [],
  };
}

export function createWorld(floor: Floor, playerId = "player-local"): World {
  const entities = new Map<string, Entity>();
  entities.set(playerId, createPlayer(playerId, floor.spawn.x, floor.spawn.y));
  const props = new Map<string, SimProp>(floor.props.map((prop) => [prop.id, { ...prop }]));
  return { floor, entities, props, tick: 0 };
}
