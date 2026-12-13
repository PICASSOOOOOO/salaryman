import { isWalkable } from "./world";
import type { Floor } from "./types";

/**
 * Every walkable tile reachable from (x, y) with 4-way steps. Used by tests to
 * prove a floor is fully connected, and the base for A* NPC pathing later.
 */
export function reachableFrom(floor: Floor, x: number, y: number): Set<number> {
  const seen = new Set<number>();
  if (!isWalkable(floor, x, y)) return seen;
  const queue: number[] = [y * floor.width + x];
  seen.add(queue[0]);
  while (queue.length) {
    const index = queue.shift()!;
    const cx = index % floor.width;
    const cy = Math.floor(index / floor.width);
    for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      const next = ny * floor.width + nx;
      if (!seen.has(next) && isWalkable(floor, nx, ny)) {
        seen.add(next);
        queue.push(next);
      }
    }
  }
  return seen;
}

/** All walkable tile indexes on the floor. */
export function walkableTiles(floor: Floor): number[] {
  const out: number[] = [];
  for (let y = 0; y < floor.height; y += 1) {
    for (let x = 0; x < floor.width; x += 1) {
      if (isWalkable(floor, x, y)) out.push(y * floor.width + x);
    }
  }
  return out;
}
