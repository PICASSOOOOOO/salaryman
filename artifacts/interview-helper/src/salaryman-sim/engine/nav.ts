import { isWalkable, isWorldWalkable, npcLingerTicks, idHash, seatAt, solidGrid } from "./world";
import { mayPass } from "./sim";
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
/** A search gives up after this many tiles (a walk across the whole lobby needs far fewer). */
const MAX_EXPANSIONS = 12000;

export function findPath(world: World, start: TilePoint, goal: TilePoint, entityId?: string): TilePoint[] {
  if (start.x === goal.x && start.y === goal.y) return [];
  if (!isWorldWalkable(world, goal.x, goal.y, entityId)) return [];

  const width = world.floor.width;
  const startIndex = tileIndex(width, start);
  const goalIndex = tileIndex(width, goal);
  const h = (i: number) => Math.abs((i % width) - goal.x) + Math.abs(Math.floor(i / width) - goal.y);
  const cameFrom = new Map<number, number>();
  const gScore = new Map<number, number>([[startIndex, 0]]);
  // binary heap of [f, index]: the old open set was scanned in full for every step
  const heap: Array<[number, number]> = [[h(startIndex), startIndex]];
  const push = (f: number, i: number) => {
    heap.push([f, i]);
    let c = heap.length - 1;
    while (c > 0) { const p = (c - 1) >> 1; if (heap[p][0] <= heap[c][0]) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; }
  };
  const pop = (): [number, number] => {
    const top = heap[0], last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let c = 0;
      for (;;) {
        const l = c * 2 + 1, r = l + 1;
        let m = c;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === c) break;
        [heap[m], heap[c]] = [heap[c], heap[m]]; c = m;
      }
    }
    return top;
  };
  const closed = new Set<number>();
  // automatic doors that would open for this walker count as open: they slide aside as you arrive
  const walker = entityId ? world.entities.get(entityId) : undefined;
  const autoDoors = new Set<number>();
  for (const prop of world.props.values()) {
    if (prop.auto && prop.interaction === "door" && prop.solid && (!prop.lock || (!!walker && mayPass(prop, walker)))) autoDoors.add(prop.y * width + prop.x);
  }
  // who stands where, indexed once per search (checking every person for every tile was the slow part)
  const occupied = new Set<number>();
  const crew = !!entityId?.startsWith("life:");
  for (const e of world.entities.values()) if (e.id !== entityId && !(e.yields && crew)) occupied.add(e.y * width + e.x);
  const solid = solidGrid(world);
  const passable = (x: number, y: number) => {
    if (!isWalkable(world.floor, x, y)) return false;
    const i = y * width + x;
    return autoDoors.has(i) || (!solid[i] && !occupied.has(i));
  };
  let budget = MAX_EXPANSIONS;

  while (heap.length) {
    const [, current] = pop();
    if (closed.has(current)) continue;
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
    closed.add(current);
    if (--budget <= 0) return []; // too far or no way through: give up instead of flooding the whole floor
    const point = { x: current % width, y: Math.floor(current / width) };
    for (const delta of CARDINALS) {
      const next = { x: point.x + delta.x, y: point.y + delta.y };
      const nextIndex = tileIndex(width, next);
      if (closed.has(nextIndex)) continue;
      if (!passable(next.x, next.y)) continue;
      const tentative = (gScore.get(current) ?? Number.POSITIVE_INFINITY) + 1;
      if (tentative >= (gScore.get(nextIndex) ?? Number.POSITIVE_INFINITY)) continue;
      cameFrom.set(nextIndex, current);
      gScore.set(nextIndex, tentative);
      push(tentative + h(nextIndex), nextIndex);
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
/** The nearest free tile next to the one they are after, and the way there. Nobody can path onto the tile their foe
 *  stands on, so heading straight for it left them rooted to the spot. */
export function besideFoe(world: World, e: Entity, foe: TilePoint): { at: { x: number; y: number }; path: Array<{ x: number; y: number }> } | null {
  if (Math.max(Math.abs(foe.x - e.x), Math.abs(foe.y - e.y)) <= 1) return null; // already there
  const near = (t: { x: number; y: number }) => Math.abs(t.x - e.x) + Math.abs(t.y - e.y);
  const spots = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]]
    .map(([dx, dy]) => ({ x: foe.x + dx, y: foe.y + dy }))
    .filter((t) => isWorldWalkable(world, t.x, t.y, e.id)).sort((a, b) => near(a) - near(b));
  for (const at of spots.slice(0, 3)) { const path = findPath(world, e, at, e.id); if (path.length) return { at, path }; }
  return null;
}

export function npcMovementIntents(world: World): Intent[] {
  const intents: Intent[] = [];
  for (const entity of world.entities.values()) {
    if (entity.kind !== "npc" || !entity.npcWaypoints?.length) continue;
    const atGoal = nextNpcGoal(entity);
    if (!atGoal) continue;
    if ((entity.downTicks ?? 0) > 0) continue;
    if ((entity.pauseTicks ?? 0) > 0) { entity.pauseTicks = (entity.pauseTicks ?? 0) - 1; continue; }
    if (entity.pose === "sit" && entity.restsAtStops) {
      // done resting: stand up and walk on
      entity.pose = "stand"; entity.seatId = null; entity.activity = "idle";
      if (entity.standAt) { entity.x = entity.standAt.x; entity.y = entity.standAt.y; entity.standAt = undefined; }
    }
    if (entity.x === atGoal.x && entity.y === atGoal.y) {
      const last = (entity.npcWaypointIndex ?? 0) === entity.npcWaypoints.length - 1;
      if (entity.leaveAtEnd && last) { world.entities.delete(entity.id); continue; }
      entity.pauseTicks = npcLingerTicks(entity.id, entity.npcWaypointIndex ?? 0);
      if (entity.restsAtStops) restOnNearbySeat(world, entity);
      entity.npcWaypointIndex = ((entity.npcWaypointIndex ?? 0) + 1) % entity.npcWaypoints.length;
      entity.npcPath = [];
    }

    const goal = nextNpcGoal(entity);
    if (!goal) continue;
    if (goal.x === entity.x && goal.y === entity.y) continue; // one spot to be at, and already there
    if (entity.npcPath?.length) {
      const reached = entity.npcPath[0];
      if (entity.x === reached.x && entity.y === reached.y) entity.npcPath.shift();
    }
    let next = entity.npcPath?.[0];
    if (!next || !(isWorldWalkable(world, next.x, next.y, entity.id) || isOpenableDoor(world, next.x, next.y, entity))) {
      entity.npcPath = findPath(world, entity, goal, entity.id);
      // someone is standing on the very spot (a witness going to a guard, a courier to you): walk up beside them
      if (!entity.npcPath.length && [...world.entities.values()].some((o) => o.id !== entity.id && o.x === goal.x && o.y === goal.y)) entity.npcPath = besideFoe(world, entity, goal)?.path ?? [];
      next = entity.npcPath[0];
    }
    if (!next) {
      // no way there right now (boxed in, a closed door): wait two seconds before searching again, and after
      // three tries give up on that stop; someone leaving slips out the staff door instead of trying forever
      entity.pathFails = (entity.pathFails ?? 0) + 1;
      entity.pauseTicks = 120;
      if (entity.pathFails >= 3) {
        entity.pathFails = 0;
        if (entity.leaveAtEnd) { world.entities.delete(entity.id); continue; }
        entity.npcWaypointIndex = ((entity.npcWaypointIndex ?? 0) + 1) % entity.npcWaypoints.length;
      }
      continue;
    }
    entity.pathFails = 0;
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
    // now and then someone stops mid-walk for a moment (a glance at a sign, a phone, a second thought), the same spots
    // for everyone; never while hostile, leaving, running an errand at pace or already paused here (AUTOPILOT 5)
    const here = `${entity.x},${entity.y}`;
    // a weary worker stops to stretch or rub their neck now and then, the same spots for everyone
    if (entity.weary && !entity.hostileTo && entity.glancedAt !== here && idHash(`${entity.id}:ache:${here}`) < 0.02) {
      entity.glancedAt = here;
      entity.pauseTicks = 70 + Math.floor(idHash(`${here}:ache`) * 50);
      entity.stretchKind = idHash(`${here}:${entity.id}:k`) < 0.5 ? "stretch" : "neck";
      entity.stretchUntil = Date.now() + entity.pauseTicks * 50;
      continue;
    }
    if (!entity.hostileTo && !entity.leaveAtEnd && (entity.pace ?? 1) < 3 && entity.glancedAt !== here && idHash(`${entity.id}:${here}`) < 0.012) {
      entity.glancedAt = here;
      entity.pauseTicks = 45 + Math.floor(idHash(`${here}:${entity.id}`) * 70);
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

/** Sit on a free seat on or next to where the NPC stands (sofas and benches are solid, so they stop beside one). */
function restOnNearbySeat(world: World, entity: Entity): void {
  const taken = new Set([...world.entities.values()].filter((e) => e.id !== entity.id && e.seatId).map((e) => e.seatId));
  for (const [dx, dy] of [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [-1, -1], [1, 1], [-1, 1]] as const) {
    const seat = seatAt(world.floor, entity.x + dx, entity.y + dy);
    if (!seat || taken.has(seat.id)) continue;
    entity.standAt = { x: entity.x, y: entity.y };
    entity.x = seat.x; entity.y = seat.y;
    entity.pose = "sit"; entity.seatId = seat.id; entity.activity = "resting";
    return;
  }
}

/** An automatic door this walker may pass (it slides open as they come up to it). */
function isOpenableDoor(world: World, x: number, y: number, walker: Entity): boolean {
  for (const prop of world.props.values()) {
    if (prop.x === x && prop.y === y && prop.auto && prop.interaction === "door" && mayPass(prop, walker)) return true;
  }
  return false;
}
