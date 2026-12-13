import type { Entity, Floor, FloorData, Seat, SeatKind, TileDef, TileSet, World } from "./types";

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

  if (!isWalkable(floor, floor.spawn.x, floor.spawn.y)) {
    throw new Error(`Floor ${data.id} spawn is not walkable`);
  }
  return floor;
}

export function tileAt(floor: Floor, x: number, y: number): TileDef | undefined {
  if (x < 0 || y < 0 || x >= floor.width || y >= floor.height) return undefined;
  return floor.tiles[floor.cells[y * floor.width + x]];
}

export function isWalkable(floor: Floor, x: number, y: number): boolean {
  const tile = tileAt(floor, x, y);
  return tile !== undefined && !tile.solid;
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
  };
}

export function createWorld(floor: Floor, playerId = "player-local"): World {
  const entities = new Map<string, Entity>();
  entities.set(playerId, createPlayer(playerId, floor.spawn.x, floor.spawn.y));
  return { floor, entities, tick: 0 };
}
