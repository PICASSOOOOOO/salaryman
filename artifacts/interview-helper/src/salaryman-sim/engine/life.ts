import { ridingOf, npcRideLook } from "../data/garage";
import { ABOARD } from "../data/cargo";
import { crewTruck } from "../data/vehicles";
import { X, Y } from "../data/plate-cuts";
/**
 * Puts tower life (data/tower-life.ts) into a live world: crew behind their counters, shift changes walking
 * to and from the elevators, tired crew sitting down on breaks, off-duty people resting in the lounges,
 * and B1 couriers carrying stock from the service elevator to the shops. Call it on floor load and
 * every few seconds; it only adds, re-routes or walks people out, never teleports anyone already walking.
 */
import { createNpc, isWalkable, isWorldWalkable, solidGrid } from "./world";
import type { Entity, World } from "./types";
import { HIRED } from "../data/hires";
import { DEAD } from "../data/deeds";
import { goneNow } from "../data/missing";
import { feudsNow } from "../data/feuds";
import { dayOf } from "../data/pablo-corp";
import { floorLife, isLifeId, lifeId, tiredness, type LifePlan } from "../data/tower-life";
import { HOUSEHOLDS, homeNow } from "../data/households";
import { patronById, patronWhere } from "../data/patrons";
import { ROSTER } from "../data/roster";
import { isWorking } from "../data/lives";
import { suiteKey, type HomeSuite } from "../data/tower-floors";

export type LifeSpots = {
  /** Where people step out of the public elevators. */
  elevators: { x: number; y: number };
  /** Where B1 couriers step out of the service elevator. */
  service: { x: number; y: number };
  /** Walkable tiles beside the lounge seats. */
  lounge: Array<{ x: number; y: number }>;
  /** Just inside the street doors. */
  street: { x: number; y: number };
  /** In front of CLASSIFIEDS, where the out-of-work wait. */
  jobs: { x: number; y: number };
  /** Each shop's keeper tile (the counter gap), by unit id. */
  shops: Map<string, { x: number; y: number }>;
};

/** The nearest walkable tile to a point (spiral out up to r). */
export function nearestWalkable(world: World, x: number, y: number, r = 6): { x: number; y: number } | null {
  for (let d = 0; d <= r; d += 1) {
    for (let dy = -d; dy <= d; dy += 1) for (let dx = -d; dx <= d; dx += 1) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== d) continue;
      if (isWorldWalkable(world, x + dx, y + dy)) return { x: x + dx, y: y + dy };
    }
  }
  return null;
}

/** Tiles near a keeper where crew work: reachable from the counter gap within a few steps (never through a wall). */
function workTiles(world: World, k: { x: number; y: number }): Array<{ x: number; y: number }> {
  const out: Array<{ x: number; y: number }> = [];
  const seen = new Set<string>([`${k.x},${k.y}`]);
  let ring = [k];
  for (let d = 1; d <= 3 && out.length < 2; d += 1) {
    const next: Array<{ x: number; y: number }> = [];
    for (const p of ring) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const q = { x: p.x + dx, y: p.y + dy }, key = `${q.x},${q.y}`;
      if (seen.has(key)) continue;
      seen.add(key);
      if (!isWalkable(world.floor, q.x, q.y) || solidGrid(world)[q.y * world.floor.width + q.x]) continue;
      next.push(q);
      if (d >= 2 && out.length < 2) out.push(q);
    }
    ring = next;
  }
  return out;
}

const pick = <T,>(xs: T[], seed: string): T => {
  let h = 0;
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return xs[h % xs.length];
};

type Route = { start: { x: number; y: number }; waypoints: Array<{ x: number; y: number }>; rests?: boolean; leaves?: boolean };

function routeFor(world: World, plan: LifePlan, spots: LifeSpots): Route | null {
  const id = plan.person.id;
  if (plan.kind === "courier") {
    const stops = plan.stops.map((s) => spots.shops.get(s)).filter((p): p is { x: number; y: number } => !!p)
      .map((p) => nearestWalkable(world, p.x, p.y, 3)).filter((p): p is { x: number; y: number } => !!p);
    if (!stops.length) return null;
    return { start: spots.service, waypoints: [...stops, spots.service], leaves: true };
  }
  if (plan.kind === "jobless") {
    // the beggars stand by the street doors, the wallet lifter drifts between the lounges, the rest watch CLASSIFIEDS
    if (plan.fate === "begging") return { start: spots.elevators, waypoints: [spots.street] };
    if (plan.fate === "crook" && spots.lounge.length > 1) return { start: spots.elevators, waypoints: [pick(spots.lounge, id), pick(spots.lounge, `${id}:b`), pick(spots.lounge, `${id}:c`)] };
    return { start: spots.elevators, waypoints: [spots.jobs, ...(spots.lounge.length ? [pick(spots.lounge, id)] : []), spots.jobs], rests: true };
  }
  if (plan.kind === "patron") {
    // in from the street (or down from the residences), two shops and a sit-down, then back out the same way
    const shops = [...spots.shops.values()];
    const at = (seed: string) => { if (!shops.length) return null; const k = pick(shops, seed); return nearestWalkable(world, k.x, k.y, 3); };
    const a = at(`${id}:p1`), b = at(`${id}:p2`);
    const door = plan.upstairs ? spots.elevators : spots.street;
    return { start: door, waypoints: [...(a ? [a] : []), ...(spots.lounge.length ? [pick(spots.lounge, `${id}:pl`)] : []), ...(b ? [b] : []), door], rests: true, leaves: true };
  }
  if (plan.kind === "offduty") {
    if (!spots.lounge.length) return null;
    // off duty people shop as well as rest (user, Dec 18: "the population seems small"): a shop, a lounge, another shop
    const shops = [...spots.shops.values()];
    const at = (seed: string) => { if (!shops.length) return null; const k = pick(shops, seed); return nearestWalkable(world, k.x, k.y, 3); };
    const a = at(`${id}:shop1`), b = at(`${id}:shop2`);
    return { start: spots.elevators, waypoints: [...(a ? [a] : []), pick(spots.lounge, id), ...(b ? [b] : []), pick(spots.lounge, `${id}:2`), spots.elevators], rests: true, leaves: true };
  }
  const keeper = spots.shops.get(plan.unitId);
  if (!keeper) return null;
  // ORIGINAL PAINT's mechanics work the hoist bays in the garage, not the counter (data/tower-floors.ts garageBays)
  const bays = [...world.props.values()].filter((p) => p.id.startsWith(`hoist-${plan.unitId}-`));
  const work = bays.length ? bays.map((b) => nearestWalkable(world, b.x, b.y - 2, 2)).filter((q): q is { x: number; y: number } => !!q).filter((_, k, all) => k % Math.max(1, Math.floor(all.length / 3)) === 0).slice(0, 3) : workTiles(world, keeper);
  if (!work.length) return null;
  if (plan.kind === "arriving") return { start: spots.elevators, waypoints: work };
  if (plan.kind === "leaving") return { start: work[0], waypoints: [spots.elevators], leaves: true };
  if (plan.onBreak && spots.lounge.length) return { start: work[0], waypoints: [pick(spots.lounge, id)], rests: true };
  return { start: work[0], waypoints: work };
}

const signature = (p: LifePlan) => (p.kind === "jobless" ? `jobless:${p.fate}` : `${p.kind}:${"onBreak" in p ? p.onBreak : ""}`);

/** Bring the world's walking roster in line with the clock. Returns how many people are out on the floor. */
export function syncTowerLife(world: World, spots: LifeSpots, now: Date): number {
  const feudDead = feudsNow(now, dayOf).dead, gone = goneNow(now.getTime());
  const plans = floorLife([...spots.shops.keys()], now).filter((p) => !HIRED.has(p.person.id) && !DEAD.has(p.person.id) && !feudDead.has(p.person.id) && !gone.has(p.person.id) && !ABOARD.has(lifeId(p.person.id)));
  const wanted = new Map(plans.map((p) => [lifeId(p.person.id), p]));
  const first = !FILLED.has(world); FILLED.add(world);
  // people whose plan ended walk to the elevators and leave, instead of vanishing
  for (const e of world.entities.values()) {
    if (!isLifeId(e.id) || wanted.has(e.id) || e.leaveAtEnd || e.dead || e.lifeSig?.startsWith("basement")) continue;
    sendHome(e, spots);
  }
  for (const [id, plan] of wanted) {
    const route = routeFor(world, plan, spots);
    if (!route) continue;
    const existing = world.entities.get(id);
    if (existing) {
      if (existing.lifeSig === signature(plan) || existing.leaveAtEnd) continue;
      // their plan changed (a break starts or ends, a shift ends): walk to the new stops from where they are
      existing.npcWaypoints = route.waypoints.map((p) => ({ ...p }));
      existing.npcWaypointIndex = 0;
      existing.npcPath = [];
      existing.restsAtStops = !!route.rests;
      existing.leaveAtEnd = !!route.leaves;
      existing.lifeSig = signature(plan);
      if (weary(plan, now)) { existing.pace = Math.max(existing.pace ?? 1, 1.5); existing.weary = true; }
      continue;
    }
    // after that they come in one by one over the first half of the hour, each at their own minute
    if (!first && roams(plan) && now.getMinutes() < share(`${id}:${now.getHours()}`) * COMING_IN) continue;
    // someone who already walked off this hour (home, back to B1) is not sent out again
    const once = `${id}@${now.getHours()}`;
    if (route.leaves && left(world).has(once)) continue;
    if (route.leaves) left(world).add(once);
    // the lobby you walk into is already busy: visitors are somewhere along their round, not all at the door
    const mid = first && roams(plan) && route.waypoints.length > 1 ? Math.floor(share(`${id}:mid`) * (route.waypoints.length - 1)) : -1;
    const from = mid >= 0 ? route.waypoints[mid] : route.start, start = nearestWalkable(world, from.x, from.y, 4);
    if (!start) continue;
    const name = plan.person.name;
    const e = createNpc(id, name, plan.kind === "courier" ? "builder" : "visitor", start.x, start.y, route.waypoints);
    if (plan.kind === "courier") e.ride = crewTruck(plan.person.id);
    // patrons who own a 150 (data/garage.ts) ride it in from the street
    if (plan.kind === "patron" && !plan.upstairs) { const r = ridingOf(plan.person.id); if (r?.kind === "owner") e.ride = npcRideLook(r.ride); }
    if (mid >= 0) e.npcWaypointIndex = mid;
    e.restsAtStops = !!route.rests;
    e.leaveAtEnd = !!route.leaves;
    e.lifeSig = signature(plan);
    // tired people walk slower and slump (the renderer reads a slow pace as a tired gait)
    if (("tired" in plan && plan.tired) || plan.kind === "leaving") e.pace = Math.max(e.pace ?? 1, 1.35);
    // six hours or more into a shift (or walking out at its end): the slumped tired gait and the odd stretch
    if (weary(plan, now)) { e.pace = Math.max(e.pace ?? 1, 1.5); e.weary = true; }
    world.entities.set(id, e);
  }
  return [...world.entities.keys()].filter(isLifeId).length;
}

/** Six hours or more into a shift, or walking out at its end. */
function weary(plan: LifePlan, now: Date): boolean {
  if (plan.kind === "leaving") return true;
  if (plan.kind !== "crew") return false;
  return tiredness(plan.person, now.getHours(), now.getMinutes()) >= 0.75;
}

/** Minutes past the hour by which everyone due in has come through the doors. */
const COMING_IN = 30;
/** Worlds that have had their first crowd. */
const FILLED = new WeakSet<World>();
/** People on a round of the shops and lounges, rather than at a post. */
const roams = (p: LifePlan) => p.kind === "patron" || p.kind === "offduty";
/** A steady share, 0 to 1, for a word: the same person always gets the same one. */
const share = (seed: string) => { let h = 2166136261; for (let i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619); h ^= h >>> 15; return ((Math.imul(h, 2246822519) >>> 0) % 10007) / 10007; };

const LEFT = new WeakMap<World, Set<string>>();
const left = (w: World) => { let s = LEFT.get(w); if (!s) { s = new Set(); LEFT.set(w, s); } return s; };

function sendHome(e: Entity, spots: LifeSpots): void {
  if (e.pose === "sit") { e.pose = "stand"; e.seatId = null; if (e.standAt) { e.x = e.standAt.x; e.y = e.standAt.y; e.standAt = undefined; } }
  const outside = e.id.startsWith("life:patron-") && patronById(e.id.slice(5))?.home.kind === "outside";
  e.npcWaypoints = [{ ...(e.npcRole === "builder" ? spots.service : outside ? spots.street : spots.elevators) }];
  e.npcWaypointIndex = 0;
  e.npcPath = [];
  e.restsAtStops = false;
  e.leaveAtEnd = true;
}

/** The fixed spots on the shared plate (lobby): elevator aisle, the service elevator, lounge seats. */
export function lifeSpots(world: World, shops: Array<{ businessId: string; x: number; y: number }>): LifeSpots {
  const elevators = nearestWalkable(world, X(114), Y(114), 8) ?? { x: world.floor.spawn.x, y: world.floor.spawn.y };
  const service = nearestWalkable(world, X(86), Y(15), 8) ?? elevators;
  const lounge: Array<{ x: number; y: number }> = [];
  for (const s of world.floor.seats.values()) {
    if (s.kind !== "rest") continue;
    const p = nearestWalkable(world, s.x, s.y, 2);
    if (p) lounge.push(p);
  }
  const jobs = nearestWalkable(world, Math.floor(world.floor.width / 2) - 8, world.floor.height - 20, 6) ?? elevators;
  const street = nearestWalkable(world, Math.floor(world.floor.width / 2) - 6, world.floor.height - 7, 6) ?? jobs;
  return { elevators, service, lounge, jobs, street, shops: new Map(shops.map((s) => [s.businessId, { x: s.x, y: s.y }])) };
}

/** People at home on a residential floor: whoever lives in each home and is awake and off work is inside it. */
export function syncHomeLife(world: World, homes: readonly HomeSuite[], now: Date): number {
  const hour = now.getHours();
  const elevators = nearestWalkable(world, X(114), Y(114), 8) ?? { x: world.floor.spawn.x, y: world.floor.spawn.y };
  const wanted = new Set<string>();
  const homeSpots = new Map(homes.map((home) => [home.householdId, home.spots.map((p) => nearestWalkable(world, p.x, p.y, 3)).filter((p): p is { x: number; y: number } => !!p)]));
  const apartments = homes.filter((home) => HOUSEHOLDS.find((x) => x.id === home.householdId)?.kind !== "hotel" && HOUSEHOLDS.find((x) => x.id === home.householdId)?.kind !== "dorm");
  for (const home of homes) {
    const h = HOUSEHOLDS.find((x) => x.id === home.householdId);
    if (!h) continue;
    const own = homeSpots.get(home.householdId) ?? [];
    if (!own.length) continue;
    for (const person of homeNow(h, hour)) {
      // evenings on the apartment floors: some neighbors spend the hour at someone else's place
      const visit = visitFor(person.id, hour, home, apartments);
      const spots = visit ? homeSpots.get(visit.householdId) ?? own : own;
      const id = lifeId(person.id);
      wanted.add(id);
      if (world.entities.has(id)) continue;
      const start = nearestWalkable(world, spots[0].x, spots[0].y, 4);
      if (!start) continue;
      const e = createNpc(id, person.name, "visitor", start.x, start.y, [...spots.slice(1), spots[0]]);
      e.keys = [`card:${suiteKey(home.slotId)}`, ...(visit ? [`card:${suiteKey(visit.slotId)}`] : [])];
      e.restsAtStops = true;
      e.lifeSig = visit ? `visiting:${HOUSEHOLDS.find((x) => x.id === visit.householdId)?.surname ?? ""}` : person.adult ? "home" : "child";
      e.bedSide = spots[1] ?? spots[0];
      world.entities.set(id, e);
    }
  }
  // off to work or to bed: out through their door (people asleep are behind it; workers take the elevator down)
  for (const e of world.entities.values()) {
    if (!isLifeId(e.id) || wanted.has(e.id) || e.leaveAtEnd || e.dead) continue;
    const working = e.lifeSig === "home" && (() => { const pt = patronById(e.id.slice(5)); if (pt) return patronWhere(pt, now) !== "asleep"; const p = ROSTER.find((n) => lifeId(n.id) === e.id); return p ? isWorking(p, hour) : false; })();
    // off to work: out to the elevators; off to bed (or a child's bedtime): to the bed, where they stay out of sight
    sendHome(e, { elevators: working || !e.bedSide ? elevators : e.bedSide, service: elevators, lounge: [], jobs: elevators, street: elevators, shops: new Map() });
  }
  return wanted.size;
}

/** A neighbor's home to spend this evening hour in (5 to 10 PM, about one person in six), or none. */
function visitFor(personId: string, hour: number, home: HomeSuite, apartments: readonly HomeSuite[]): HomeSuite | null {
  if (hour < 17 || hour >= 22 || !apartments.includes(home) || apartments.length < 2) return null;
  let h = 0;
  for (const c of `${personId}:visit:${hour}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  if (h % 6 !== 0) return null;
  const others = apartments.filter((x) => x !== home);
  return others[(h >>> 3) % others.length];
}
