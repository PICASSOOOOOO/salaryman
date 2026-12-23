import { invalidateCollision, isWorldWalkable, seatAt } from "./world";
import type { Entity, Facing, Intent, Seat, SimEvent, SimProp, World } from "./types";

/** Fixed simulation rate. Movement and timers advance in these steps only. */
export const STEP_SECONDS = 1 / 60;
/** Delay before a held direction starts repeating, then the repeat interval. */
export const MOVE_FIRST_REPEAT = 0.12;
/** Walking is a stroll (user, Dec 16): unhurried unless a perk (soda, beer) speeds you up. */
export const MOVE_REPEAT = 0.29; // sluggish at 0.34, frantic at 0.24 (user, Dec 17)
/** Shift is a jog, not a sprint: about a third faster than the stroll. */
export const MOVE_REPEAT_RUN = 0.16;
/** Sneaking is slow and quiet. */
export const MOVE_REPEAT_SNEAK = 0.44;
/** A hop lasts half a second. */
export const JUMP_TICKS = 30;
/** A knock is three raps. */
export const KNOCK_TICKS = 36;

const dirOf = (f: Facing): [number, number] => (f === "n" ? [0, -1] : f === "s" ? [0, 1] : f === "e" ? [1, 0] : [-1, 0]);
/** Low things you can vault: seats, tables, benches, crates, bins, plants. Never walls, doors, counters or machines. */
const LOW = /^(chair|stool|bench|sofa|table|coffee|crate|bin|plant|rug|bedroll|desk)/;
function vault(world: World, e: Entity): boolean {
  const [dx, dy] = e.lastDir && e.wasMoving ? [e.lastDir.dx, e.lastDir.dy] : dirOf(e.facing);
  const ox = e.x + dx, oy = e.y + dy, lx = e.x + dx * 2, ly = e.y + dy * 2;
  if (isWorldWalkable(world, ox, oy, e.id) || !isWorldWalkable(world, lx, ly, e.id)) return false;
  let low = false;
  for (const p of world.props.values()) {
    if (p.x !== ox || p.y !== oy || !p.solid) continue;
    if (!LOW.test(p.sprite) || p.interaction === "door") return false;
    low = true;
  }
  if (!low) return false;
  e.x = lx; e.y = ly;
  return true;
}
/** A dodge roll (user, Dec 18): a quick tuck two tiles the way you are moving or facing. False when there is no room. */
export function roll(world: World, e: Entity): boolean {
  if ((e.rollTicks ?? 0) > 0 || e.pose === "sit") return false;
  const [dx, dy] = e.lastDir && e.wasMoving ? [e.lastDir.dx, e.lastDir.dy] : dirOf(e.facing);
  let n = 0;
  for (let k = 0; k < 2; k += 1) { if (!isWorldWalkable(world, e.x + dx, e.y + dy, e.id)) break; e.x += dx; e.y += dy; n += 1; }
  if (!n) return false;
  e.rollTicks = 24; e.kneeling = false; e.dodgeTicks = Math.max(e.dodgeTicks ?? 0, 18);
  return true;
}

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
  // benches and sofas are three tiles wide: you can sit from either end or from the front
  for (const [dx, dy] of [...order, [2, 0], [-2, 0], [0, 2], [0, -2], [1, -1], [-1, -1], [1, 1], [-1, 1]] as Array<[number, number]>) {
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
      if (prop.interaction === "door" && prop.lock && !prop.open && !mayPass(prop, entity)) {
        // locked and you have no key: the game decides (pick it, force it, or just a denied buzz)
        events.push({ type: "interacted", entityId: entity.id, targetId: prop.id, targetKind: "prop" });
      } else if (prop.interaction === "door") {
        prop.open = !prop.open;
        prop.solid = !prop.open;
        invalidateCollision(world);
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
/** Whether this person may go through this door: unlocked, or holding the passcode or card, or the person the fingerprint belongs to. */
export function mayPass(prop: SimProp, entity: Entity): boolean {
  const lock = prop.lock;
  if (!lock) return true;
  // locks keep people out, never in: from inside the room the door always opens
  const r = lock.exitRect;
  if (r && entity.x >= r.x0 && entity.x <= r.x1 && entity.y >= r.y0 && entity.y <= r.y1) return true;
  // let in by whoever is inside (a knock that was answered)
  if (entity.keys?.includes(`visit:${prop.id}`)) return true;
  if (entity.keys?.includes(`forced:${prop.id}`)) return true; // a crew with a crowbar (data/safe.ts)
  if (lock.method === "passcode") return !!entity.keys?.includes(`pass:${lock.key}`);
  if (lock.method === "keycard") return !!entity.keys?.includes(`card:${lock.key}`);
  return entity.id === lock.key;
}
const DOOR_OPEN_RANGE = 2;
const DOOR_CLOSE_RANGE = 3;
/** Automatic doors open for anyone allowed who comes near and close once nobody is close. Locked doors stay shut and say so. */
function autoDoors(world: World, events: SimEvent[]): void {
  // people bucketed into 8-tile squares once a tick, so each door only looks at who is actually nearby
  const B = 8, buckets = new Map<number, Entity[]>();
  for (const e of world.entities.values()) {
    const k = Math.floor(e.x / B) * 4096 + Math.floor(e.y / B);
    const list = buckets.get(k); if (list) list.push(e); else buckets.set(k, [e]);
  }
  const R = Math.max(DOOR_OPEN_RANGE, DOOR_CLOSE_RANGE);
  for (const prop of world.props.values()) {
    if (!prop.auto || prop.interaction !== "door") continue;
    let allowed = false, near = false, denied: Entity | null = null;
    const bx0 = Math.floor((prop.x - R) / B), bx1 = Math.floor((prop.x + R) / B), by0 = Math.floor((prop.y - R) / B), by1 = Math.floor((prop.y + R) / B);
    for (let bx = bx0; bx <= bx1; bx++) for (let by = by0; by <= by1; by++) {
      const list = buckets.get(bx * 4096 + by); if (!list) continue;
      for (const e of list) {
        const d = Math.abs(e.x - prop.x) + Math.abs(e.y - prop.y);
        if (d > R) continue;
        const ok = mayPass(prop, e);
        if (d <= DOOR_OPEN_RANGE) { if (ok) allowed = true; else if (e.kind === "player" && d <= 1) denied = e; }
        if (d <= DOOR_CLOSE_RANGE && ok) near = true;
      }
    }
    if (allowed && !prop.open) { prop.open = true; prop.solid = false; invalidateCollision(world); events.push({ type: "door-toggled", propId: prop.id, open: true }); }
    else if (!near && prop.open) { prop.open = false; prop.solid = true; invalidateCollision(world); events.push({ type: "door-toggled", propId: prop.id, open: false }); }
    if (denied && !prop.open && world.tick % 40 === 0 && prop.lock) events.push({ type: "door-denied", propId: prop.id, entityId: denied.id, method: prop.lock.method });
  }
}

export function step(world: World, intents: readonly Intent[]): SimEvent[] {
  const events: SimEvent[] = [];
  const moving = new Map<string, { dx: number; dy: number; run: boolean; sneak: boolean; strafe?: boolean }>();

  for (const intent of intents) {
    const entity = world.entities.get(intent.entityId);
    if (!entity) continue;
    if (intent.type === "move") {
      if (intent.dx || intent.dy) moving.set(entity.id, { dx: intent.dx, dy: intent.dy, run: intent.run === true && intent.sneak !== true, sneak: intent.sneak === true, strafe: intent.strafe === true });
    } else if (intent.type === "knock") {
      knock(world, entity, events);
    } else if (intent.type === "kneel") {
      if (entity.pose !== "sit") entity.kneeling = !entity.kneeling;
    } else if (intent.type === "jump") {
      if (entity.pose !== "sit" && entity.jumpTicks === 0) {
        entity.jumpTicks = JUMP_TICKS; entity.kneeling = false;
        // a vault (user, Dec 18: athletics): jumping at something low (a chair, a table, a bench, a crate) carries you over it
        if (vault(world, entity)) events.push({ type: "vaulted", entityId: entity.id });
      }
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
    if ((entity.fightTicks ?? 0) > 0) entity.fightTicks = (entity.fightTicks ?? 0) - 1;
    if ((entity.punchTicks ?? 0) > 0) entity.punchTicks = (entity.punchTicks ?? 0) - 1;
    if ((entity.rollTicks ?? 0) > 0) entity.rollTicks = (entity.rollTicks ?? 0) - 1;
    const move = moving.get(entity.id);
    if (!move) {
      // braking (user, Dec 18): let go mid-run and you slide one more tile before you stop
      if (entity.wasMoving && entity.running && entity.lastDir && entity.kind === "player" && tryStep(world, entity, entity.lastDir.dx, entity.lastDir.dy)) {
        events.push({ type: "moved", entityId: entity.id, x: entity.x, y: entity.y });
        events.push({ type: "braked", entityId: entity.id });
      }
      entity.wasMoving = false;
      entity.running = false;
      entity.sneaking = false;
      // NPCs keep what is left of their stride when they hesitate for a tick (a path recompute, a door), so they never
      // take a quick double step; the player's next press answers at once
      if (entity.kind === "player") entity.moveCooldown = 0;
      if (entity.activity === "walking") entity.activity = "idle";
      continue;
    }
    const firstPress = !entity.wasMoving;
    entity.wasMoving = true;
    if ((!firstPress || entity.kind !== "player") && entity.moveCooldown > 0) continue;
    // strafing keeps your facing (hold Z)
    if (!move.strafe) entity.facing = faceToward(move.dx, move.dy, entity.facing);
    entity.running = move.run && entity.pose !== "sit";
    entity.kneeling = false;
    entity.sneaking = move.sneak && entity.pose !== "sit";
    // an even rhythm (user, Dec 18: "walking is glitchy, not smooth"): the first step goes at once and every step after,
    // the first repeat included, waits the same stride, so the body glides at one speed instead of lurching
    const stride = (entity.running ? MOVE_REPEAT_RUN : entity.sneaking ? MOVE_REPEAT_SNEAK : MOVE_REPEAT * (entity.pace ?? 1)) * (move.dx && move.dy ? 1.35 : 1) * (move.strafe ? 1.15 : 1);
    entity.moveCooldown = firstPress ? Math.max(MOVE_FIRST_REPEAT, stride) : stride;

    if (entity.pose === "sit") {
      // Any direction gets you out of the chair; the next step walks.
      standUp(entity, events);
      continue;
    }
    if (tryStep(world, entity, move.dx, move.dy)) {
      entity.lastDir = { dx: move.dx, dy: move.dy };
      entity.activity = "walking";
      events.push({ type: "moved", entityId: entity.id, x: entity.x, y: entity.y });
    } else {
      events.push({ type: "bumped", entityId: entity.id });
    }
  }

  autoDoors(world, events);
  world.tick += 1;
  return events;
}
