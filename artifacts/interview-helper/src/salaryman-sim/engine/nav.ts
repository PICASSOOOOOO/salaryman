import { isWalkable, isWorldWalkable, npcLingerTicks } from "./world";
import type { Entity, Floor, Intent, World } from "./types";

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

export type TilePoint = { x: number; y: number };

const CARDINALS: ReadonlyArray<TilePoint> = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

const tileIndex = (width: number, point: TilePoint) => point.y * width + point.x;

/** A* path with prop/entity collision; result excludes the start tile. */
export function findPath(world: World, start: TilePoint, goal: TilePoint, entityId?: string): TilePoint[] {
  if (start.x === goal.x && start.y === goal.y) return [];
  if (!isWorldWalkable(world, goal.x, goal.y, entityId)) return [];

  const width = world.floor.width;
  const startIndex = tileIndex(width, start);
  const goalIndex = tileIndex(width, goal);
  const open = new Set<number>([startIndex]);
  const cameFrom = new Map<number, number>();
  const gScore = new Map<number, number>([[startIndex, 0]]);
  const fScore = new Map<number, number>([[startIndex, Math.abs(start.x - goal.x) + Math.abs(start.y - goal.y)]]);

  while (open.size) {
    let current = -1;
    let lowest = Number.POSITIVE_INFINITY;
    for (const candidate of open) {
      const score = fScore.get(candidate) ?? Number.POSITIVE_INFINITY;
      if (score < lowest) {
        current = candidate;
        lowest = score;
      }
    }
    if (current === goalIndex) {
      const path: TilePoint[] = [];
      let cursor = current;
      while (cursor !== startIndex) {
        path.push({ x: cursor % width, y: Math.floor(cursor / width) });
        const parent = cameFrom.get(cursor);
        if (parent === undefined) return [];
        cursor = parent;
      }
      return path.reverse();
    }

    open.delete(current);
    const point = { x: current % width, y: Math.floor(current / width) };
    for (const delta of CARDINALS) {
      const next = { x: point.x + delta.x, y: point.y + delta.y };
      const nextIndex = tileIndex(width, next);
      if (!isWorldWalkable(world, next.x, next.y, entityId)) continue;
      const tentative = (gScore.get(current) ?? Number.POSITIVE_INFINITY) + 1;
      if (tentative >= (gScore.get(nextIndex) ?? Number.POSITIVE_INFINITY)) continue;
      cameFrom.set(nextIndex, current);
      gScore.set(nextIndex, tentative);
      fScore.set(nextIndex, tentative + Math.abs(next.x - goal.x) + Math.abs(next.y - goal.y));
      open.add(nextIndex);
    }
  }
  return [];
}

function nextNpcGoal(entity: Entity): TilePoint | null {
  const waypoints = entity.npcWaypoints ?? [];
  if (!waypoints.length) return null;
  const currentIndex = entity.npcWaypointIndex ?? 0;
  return waypoints[currentIndex % waypoints.length] ?? null;
}

/** One A* step per NPC; blocked routes are recalculated as the world changes. */
export function npcMovementIntents(world: World): Intent[] {
  const intents: Intent[] = [];
  for (const entity of world.entities.values()) {
    if (entity.kind !== "npc" || !entity.npcWaypoints?.length) continue;
    const atGoal = nextNpcGoal(entity);
    if (!atGoal) continue;
    if ((entity.downTicks ?? 0) > 0) continue;
    if ((entity.pauseTicks ?? 0) > 0) { entity.pauseTicks = (entity.pauseTicks ?? 0) - 1; continue; }
    if (entity.x === atGoal.x && entity.y === atGoal.y) {
      entity.pauseTicks = npcLingerTicks(entity.id, entity.npcWaypointIndex ?? 0);
      entity.npcWaypointIndex = ((entity.npcWaypointIndex ?? 0) + 1) % entity.npcWaypoints.length;
      entity.npcPath = [];
    }

    const goal = nextNpcGoal(entity);
    if (!goal) continue;
    if (entity.npcPath?.length) {
      const reached = entity.npcPath[0];
      if (entity.x === reached.x && entity.y === reached.y) entity.npcPath.shift();
    }
    let next = entity.npcPath?.[0];
    if (!next || !isWorldWalkable(world, next.x, next.y, entity.id)) {
      entity.npcPath = findPath(world, entity, goal, entity.id);
      next = entity.npcPath[0];
    }
    if (!next) continue;
    // stuck (a shut door, a wall, someone standing there): after about two seconds give up on this stop and move on,
    // so nobody walks in place against a wall
    if (entity.stuckAt && entity.stuckAt.x === entity.x && entity.stuckAt.y === entity.y) entity.stuckTicks = (entity.stuckTicks ?? 0) + 1;
    else { entity.stuckAt = { x: entity.x, y: entity.y }; entity.stuckTicks = 0; }
    if ((entity.stuckTicks ?? 0) > 120) {
      entity.npcWaypointIndex = ((entity.npcWaypointIndex ?? 0) + 1) % entity.npcWaypoints.length;
      entity.npcPath = [];
      entity.stuckTicks = 0;
      entity.pauseTicks = 90;
      continue;
    }
    intents.push({
      type: "move",
      entityId: entity.id,
      dx: Math.sign(next.x - entity.x) as -1 | 0 | 1,
      dy: Math.sign(next.y - entity.y) as -1 | 0 | 1,
    });
  }
  return intents;
}
