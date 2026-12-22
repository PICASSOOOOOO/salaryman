/**
 * The building inspection (user, Dec 22: "let us master one building's interior and systems"): walks a floor from the
 * elevators through every door and reports what nobody can get to: things to use, seats, people at their posts, and rooms
 * cut off from the rest. Run over every open floor by inspection.test.ts, so a layout change can never wall something in.
 */
import { isWalkable, solidGrid } from "./world";
import type { World } from "./types";

export type Finding = { kind: "unusable" | "seat" | "pocket"; id: string; x: number; y: number; size?: number };

/** Every tile a person can walk to from `start`; doors count as open (whether you hold the key is another matter). */
export function reachable(world: World, start: { x: number; y: number }): Uint8Array {
  const { width, height } = world.floor;
  const open = walkGrid(world), seen = new Uint8Array(width * height);
  const q = [start.y * width + start.x];
  seen[q[0]] = 1;
  while (q.length) {
    const i = q.pop()!, x = i % width;
    for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width]) {
      if (j < 0 || j >= seen.length || seen[j] || !open[j]) continue;
      seen[j] = 1; q.push(j);
    }
  }
  return seen;
}
function walkGrid(world: World): Uint8Array {
  const { floor } = world, solid = solidGrid(world), g = new Uint8Array(floor.width * floor.height);
  for (let y = 0; y < floor.height; y++) for (let x = 0; x < floor.width; x++) {
    const i = y * floor.width + x;
    if (!solid[i] && isWalkable(floor, x, y)) g[i] = 1;
  }
  for (const p of world.props.values()) if (p.interaction === "door" && isWalkable(floor, p.x, p.y)) g[p.y * floor.width + p.x] = 1;
  return g;
}

export function inspect(world: World, start: { x: number; y: number }): Finding[] {
  const { width, height, seats } = world.floor;
  const seen = reachable(world, start), open = walkGrid(world), out: Finding[] = [];
  const near = (x: number, y: number, r: number) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const a = x + dx, b = y + dy;
      if (a >= 0 && b >= 0 && a < width && b < height && seen[b * width + a]) return true;
    }
    return false;
  };
  for (const p of world.props.values()) if (p.interaction && !near(p.x, p.y, 1)) out.push({ kind: "unusable", id: `${p.interaction}:${p.id}`, x: p.x, y: p.y });
  for (const s of seats.values()) if (!near(s.x, s.y, 1)) out.push({ kind: "seat", id: s.id, x: s.x, y: s.y });
  // rooms nobody can enter
  const done = new Uint8Array(seen);
  for (let i = 0; i < open.length; i++) {
    if (!open[i] || done[i]) continue;
    let size = 0; const q = [i]; done[i] = 1;
    while (q.length) {
      const k = q.pop()!, x = k % width; size++;
      for (const j of [x > 0 ? k - 1 : -1, x < width - 1 ? k + 1 : -1, k - width, k + width]) if (j >= 0 && j < open.length && open[j] && !done[j]) { done[j] = 1; q.push(j); }
    }
    if (size >= 4) out.push({ kind: "pocket", id: "room", x: i % width, y: Math.floor(i / width), size });
  }
  return out;
}
