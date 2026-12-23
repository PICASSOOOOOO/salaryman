/**
 * Private rooms (user, Dec 18: "private offices have a privacy setting to fog out the room so we can't see inside"): a door
 * marked private fogs the room behind it for anyone outside that room. The room is found from the walls themselves: a fill
 * from each side of the door, bounded by walls, doors and the suite's own edges; the smaller side is the room.
 */
import { suiteRect, type Piece } from "./build";
import { suiteFrame } from "./suite-plans";

export type Rect = { x0: number; y0: number; x1: number; y1: number };
const BARRIER = new Set(["wall", "wallv", "door", "doorv"]);



export function roomBehind(slotId: string, pieces: ReadonlyArray<Pick<Piece, "type" | "x" | "y">>, door: Pick<Piece, "type" | "x" | "y">): Rect | null {
  const r = suiteRect(slotId);
  if (!r) return null;
  const blocked = new Set(pieces.filter((p) => BARRIER.has(p.type)).map((p) => `${p.x},${p.y}`));
  const area = (r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1);
  const f = suiteFrame(slotId), mat = f ? f.at(f.aisle, 0) : null;
  const fill = (sx: number, sy: number, any = false): Rect | null => {
    if (sx < r.x0 || sx > r.x1 || sy < r.y0 || sy > r.y1 || blocked.has(`${sx},${sy}`)) return null;
    const seen = new Set([`${sx},${sy}`]);
    const q = [[sx, sy]];
    const box = { x0: sx, y0: sy, x1: sx, y1: sy };
    while (q.length) {
      const [x, y] = q.pop()!;
      box.x0 = Math.min(box.x0, x); box.x1 = Math.max(box.x1, x); box.y0 = Math.min(box.y0, y); box.y1 = Math.max(box.y1, y);
      if ((mat && x === mat.x && y === mat.y) || (!any && seen.size > area / 2)) return null; // leaked into the rest of the suite: not a room
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy, k = `${nx},${ny}`;
        if (nx < r.x0 || nx > r.x1 || ny < r.y0 || ny > r.y1 || seen.has(k) || blocked.has(k)) continue;
        seen.add(k); q.push([nx, ny]);
      }
    }
    return box;
  };
  const sides: Array<[number, number]> = door.type === "doorv" ? [[door.x - 1, door.y], [door.x + 1, door.y]] : [[door.x, door.y - 1], [door.x, door.y + 1]];
  const rooms = sides.map(([x, y]) => fill(x, y)).filter((b): b is Rect => !!b);
  // a small suite's one back office can be more than half of it: then it is the side without the front door
  if (!rooms.length) rooms.push(...sides.map(([x, y]) => fill(x, y, true)).filter((b): b is Rect => !!b));
  if (!rooms.length) return null;
  return rooms.sort((a, b) => (a.x1 - a.x0 + 1) * (a.y1 - a.y0 + 1) - (b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1))[0];
}

/** Every fogged room in a suite's layout. */
export function privateRooms(slotId: string, pieces: ReadonlyArray<Piece>): Rect[] {
  return pieces.filter((p) => p.priv && (p.type === "door" || p.type === "doorv")).map((d) => roomBehind(slotId, pieces, d)).filter((b): b is Rect => !!b);
}

/** Every walled room a layout builds (any door with a plate), fogged or not: talk does not carry out of them. */
export function builtRooms(slotId: string, pieces: ReadonlyArray<Piece>): Rect[] {
  return pieces.filter((p) => p.plate && (p.type === "door" || p.type === "doorv")).map((d) => roomBehind(slotId, pieces, d)).filter((b): b is Rect => !!b);
}
const inRect = (r: Rect, x: number, y: number) => x >= r.x0 - 0.5 && x <= r.x1 + 0.5 && y >= r.y0 - 0.5 && y <= r.y1 + 0.5;
/** (user, Dec 21: "walls block that; some low murmured sound but nothing you can hear or translate") which built room
 *  a spot is in (-1 for none); two people in different rooms are behind a wall from each other. */
export const roomIndex = (rooms: readonly Rect[], x: number, y: number): number => rooms.findIndex((r) => inRect(r, x, y));
