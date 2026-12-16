import { isWorldWalkable, seatAt } from "./world";
import type { Entity, Facing, Intent, Seat, SimEvent, World } from "./types";

/** Fixed simulation rate. Movement and timers advance in these steps only. */
export const STEP_SECONDS = 1 / 60;
/** Delay before a held direction starts repeating, then the repeat interval. */
export const MOVE_FIRST_REPEAT = 0.18;
export const MOVE_REPEAT = 0.09;
/** Running is a little over half again as fast as walking. */
export const MOVE_REPEAT_RUN = 0.055;
/** Sneaking is slow and quiet. */
export const MOVE_REPEAT_SNEAK = 0.15;
/** A hop lasts half a second. */
export const JUMP_TICKS = 30;
/** A knock is three raps. */
export const KNOCK_TICKS = 36;

function faceToward(dx: number, dy: number, current: Facing): Facing {
  if (dy < 0) return "n";
  if (dy > 0) return "s";
  if (dx > 0) return "e";
  if (dx < 0) return "w";
  return current;
}

function seatTaken(world: World, seat: Seat, self: Entity): boolean {
  for (const other of world.entities.values()) {
    if (other !== self && other.seatId === seat.id) return true;
  }
  return false;
}

function standUp(entity: Entity, events: SimEvent[]): void {
  entity.pose = "stand";
  entity.seatId = null;
  entity.activity = "idle";
  events.push({ type: "stood", entityId: entity.id });
}

function sitDown(entity: Entity, seat: Seat, events: SimEvent[]): void {
  entity.x = seat.x;
  entity.y = seat.y;
  entity.pose = "sit";
  entity.seatId = seat.id;
  entity.activity = seat.kind === "desk" ? "working" : seat.kind === "rest" ? "resting" : "meeting";
  events.push({ type: "sat", entityId: entity.id, seatId: seat.id, seatKind: seat.kind });
}

/** A free seat the entity is standing on, or else one next to it (facing first). */
export function reachableSeat(world: World, entity: Entity): Seat | null {
  const here = seatAt(world.floor, entity.x, entity.y);
  if (here && !seatTaken(world, here, entity)) return here;
  const order: Array<[number, number]> = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  const facingVector: Record<Facing, [number, number]> = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] };
  order.sort(([ax, ay], [bx, by]) => {
    const [fx, fy] = facingVector[entity.facing];
    return Number(bx === fx && by === fy) - Number(ax === fx && ay === fy);
  });
  for (const [dx, dy] of order) {
    const seat = seatAt(world.floor, entity.x + dx, entity.y + dy);
    if (seat && !seatTaken(world, seat, entity)) return seat;
  }
  return null;
}

/** Try one tile step with wall sliding: full diagonal, then each axis alone. */
function tryStep(world: World, entity: Entity, dx: number, dy: number): boolean {
  const candidates: Array<[number, number]> = [];
  if (dx && dy) {
    // No squeezing diagonally between two solid corners.
    const openX = isWorldWalkable(world, entity.x + dx, entity.y, entity.id);
    const openY = isWorldWalkable(world, entity.x, entity.y + dy, entity.id);
    if (openX || openY) candidates.push([dx, dy]);
    candidates.push([dx, 0], [0, dy]);
  } else {
    candidates.push([dx, dy]);
  }
  for (const [cx, cy] of candidates) {
    if (isWorldWalkable(world, entity.x + cx, entity.y + cy, entity.id)) {
      entity.x += cx;
      entity.y += cy;
      return true;
    }
  }
  return false;
}

function facingDelta(facing: Facing): [number, number] {
  if (facing === "n") return [0, -1];
  if (facing === "e") return [1, 0];
  if (facing === "w") return [-1, 0];
  return [0, 1];
}

function interactionOrder(entity: Entity): Array<[number, number]> {
  const [fx, fy] = facingDelta(entity.facing);
  return [
    [fx, fy],
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, 0],
  ];
}

/** Knock on whatever is directly in front: a closed door, a person, or nothing. */
function knock(world: World, entity: Entity, events: SimEvent[]): void {
  if (entity.pose === "sit" || entity.knockTicks > 0) return;
  entity.knockTicks = KNOCK_TICKS;
  entity.kneeling = false;
  const [dx, dy] = facingDelta(entity.facing);
  const x = entity.x + dx;
  const y = entity.y + dy;
  const door = [...world.props.values()].find((p) => p.x === x && p.y === y && p.interaction === "door" && !p.open);
  if (door) { events.push({ type: "knocked", entityId: entity.id, target: "door", targetId: door.id }); return; }
  const npc = [...world.entities.values()].find((e) => e.kind === "npc" && e.x === x && e.y === y);
  if (npc) { events.push({ type: "knocked", entityId: entity.id, target: "npc", targetId: npc.id }); return; }
  events.push({ type: "knocked", entityId: entity.id, target: "none" });
}

function interact(world: World, entity: Entity, events: SimEvent[]): boolean {
  for (const [dx, dy] of interactionOrder(entity)) {
    const x = entity.x + dx;
    const y = entity.y + dy;
    const prop = [...world.props.values()].find((candidate) =>
      candidate.x === x && candidate.y === y && candidate.interaction,
    );
    if (prop) {
      if (prop.interaction === "door") {
        prop.open = !prop.open;
        prop.solid = !prop.open;
        events.push({ type: "door-toggled", propId: prop.id, open: prop.open });
      } else {
        events.push({ type: "interacted", entityId: entity.id, targetId: prop.id, targetKind: "prop" });
      }
      return true;
    }
    const npc = [...world.entities.values()].find((candidate) =>
      candidate.kind === "npc" && candidate.x === x && candidate.y === y,
    );
    if (npc) {
      events.push({ type: "interacted", entityId: entity.id, targetId: npc.id, targetKind: "npc" });
      return true;
    }
  }
  return false;
}

/**
 * Advance the world by exactly one fixed step. Intents are consumed here only,
 * so input timing never leaks into simulation results.
 */
export function step(world: World, intents: readonly Intent[]): SimEvent[] {
  const events: SimEvent[] = [];
  const moving = new Map<string, { dx: number; dy: number; run: boolean; sneak: boolean }>();

  for (const intent of intents) {
    const entity = world.entities.get(intent.entityId);
    if (!entity) continue;
    if (intent.type === "move") {
      if (intent.dx || intent.dy) moving.set(entity.id, { dx: intent.dx, dy: intent.dy, run: intent.run === true && intent.sneak !== true, sneak: intent.sneak === true });
    } else if (intent.type === "knock") {
      knock(world, entity, events);
    } else if (intent.type === "kneel") {
      if (entity.pose !== "sit") entity.kneeling = !entity.kneeling;
    } else if (intent.type === "jump") {
      if (entity.pose !== "sit" && entity.jumpTicks === 0) { entity.jumpTicks = JUMP_TICKS; entity.kneeling = false; }
    } else if (intent.type === "interact") {
      if (entity.pose === "sit") {
        standUp(entity, events);
      } else {
        const seat = reachableSeat(world, entity);
        if (seat) sitDown(entity, seat, events);
        else interact(world, entity, events);
      }
    }
  }

  for (const entity of world.entities.values()) {
    entity.moveCooldown = Math.max(0, entity.moveCooldown - STEP_SECONDS);
    if (entity.jumpTicks > 0) entity.jumpTicks -= 1;
    if (entity.knockTicks > 0) entity.knockTicks -= 1;
    const move = moving.get(entity.id);
    if (!move) {
      entity.wasMoving = false;
      entity.running = false;
      entity.sneaking = false;
      entity.moveCooldown = 0;
      if (entity.activity === "walking") entity.activity = "idle";
      continue;
    }
    const firstPress = !entity.wasMoving;
    entity.wasMoving = true;
    if (!firstPress && entity.moveCooldown > 0) continue;
    entity.facing = faceToward(move.dx, move.dy, entity.facing);
    entity.running = move.run && entity.pose !== "sit";
    entity.kneeling = false;
    entity.sneaking = move.sneak && entity.pose !== "sit";
    entity.moveCooldown = firstPress ? MOVE_FIRST_REPEAT : entity.running ? MOVE_REPEAT_RUN : entity.sneaking ? MOVE_REPEAT_SNEAK : MOVE_REPEAT * (entity.pace ?? 1);

    if (entity.pose === "sit") {
      // Any direction gets you out of the chair; the next step walks.
      standUp(entity, events);
      continue;
    }
    if (tryStep(world, entity, move.dx, move.dy)) {
      entity.activity = "walking";
      events.push({ type: "moved", entityId: entity.id, x: entity.x, y: entity.y });
    } else {
      events.push({ type: "bumped", entityId: entity.id });
    }
  }

  world.tick += 1;
  return events;
}
