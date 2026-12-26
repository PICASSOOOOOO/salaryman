import { VAULT_LOCK } from "./vault";
import { goodsFor, goodsSprite, hasTables, type Face } from "./shop-goods";
import { hasDoorTile } from "./service-rooms";
import { onSale } from "./releases";
import type { FloorData, SimProp } from "../engine/types";
import { OFFICE, officeDoorId, officeOwnerId } from "./access";
import { SHADOW_TOWER } from "./shadow-tower";
import { BACK, CORE, CORE_BLOCKS, coreSprite } from "./core";
import { floorFurnishing } from "./furnishing";
import { SIZE, X, Y } from "./plate-cuts";
import { blockName, householdsOn, type Household } from "./households";
import { CORNER_STORE } from "./jobless-fates";
import { catalogItem } from "./build";
import { tradeFor } from "./trades";

/**
 * Floors 02-07 of Shadow Tower, generated from the tower roster in shadow-tower.ts
 * (the approved Floor 2-6 shops; Floor 7 is vacant). One shared floor plate:
 * a central building core (six lifts, stairs, restrooms, storage, risers; see core.ts),
 * an east-west hallway running through it, four suites on each side.
 * Shops are found by walking: the Tower has no directory.
 */
// A square building, 218 x 218 (shrunk 15%, 15%, 5% and 5% again, Dec 16-17; see plate-cuts.ts, so the clinic, hostel and shops are a short walk from the elevators), the elevator core dead center. Entrance on the south wall.
// West and east columns of long, shallow units whose long side faces the walkway; the back strip
// (stairwells, service elevators, restrooms) sits against the north wall behind a corridor.
// Walls between units are one tile thin.
const W = SIZE;
const H = SIZE;
// Shops sit close to the middle (user, Dec 16): an inner row of suites fronts the main walkway, a service walkway
// runs behind them, and an outer row of suites against the windows opens onto that service walkway.
const WALK_X0 = X(85);   // west inner suites' glass front on the main walkway
const WALK_X1 = X(143);  // east inner suites' glass front
/** The service walkways between the inner and outer rows: walls at OUTER_X (outer suites' fronts) and BACK_X (inner suites' backs). */
const OUTER_X0 = X(36), BACK_X0 = X(44), BACK_X1 = X(184), OUTER_X1 = X(192);
// eight rows of suites a side; a cross hall (y 19-23) along the north and a south hall (y 202-208) link every walkway,
// so the service walkways wrap round to the other side. No more giant corner showrooms: the space is split into suites.
// a west-east hall (y 113-117) runs through to the elevators and splits each side's eight rows into two sets of four
const LOBBY_EDGES: readonly number[] = [24, 46, 68, 90, 112, 118, 139, 160, 180, 201].map(Y);
export const MID_HALL: readonly [number, number] = [Y(112), Y(118)];
/** The rows of suites between the edges: every gap between two edges except the middle hall. */
export const rowsOf = (edges: readonly number[]): Array<[number, number]> => edges.slice(0, -1).map((e, k): [number, number] => [e, edges[k + 1]]).filter(([a, b]) => !(a === MID_HALL[0] && b === MID_HALL[1]));
const inMidHall = (y: number) => y > MID_HALL[0] && y < MID_HALL[1];
/**
 * Staggered fronts (user, Dec 16): the inner suites step back toward the middle hall, so the walkway opens into a
 * slight diamond around the elevators. West glass front per row (north to south); the east side mirrors it.
 */
const FRONT_W: readonly number[] = [95, 91, 87, 83, 83, 87, 91, 95].map(X);
export const frontX = (row: number, west: boolean) => { const f = FRONT_W[Math.max(0, Math.min(FRONT_W.length - 1, row))]; return west ? f : W - 1 - f; };
/** The inner row's front at a tile row y, or null in a hall. */
export function frontAtY(y: number, west: boolean, edges: readonly number[] = LOBBY_EDGES): number | null {
  const k = rowsOf(edges).findIndex(([a, b]) => y >= a && y <= b);
  return k < 0 ? null : frontX(k, west);
}
/** The south hall and the row of suites along the south wall (doors on the hall); the lobby keeps its middle open for the street doors. */
const SOUTH_HALL_Y1 = Y(209);
// every floor follows the lobby plan (user, Dec 16): six suites and a large corner suite a side (14 a floor); most businesses do not need much space; only the lobby has reception
const UPPER_EDGES: readonly number[] = [...LOBBY_EDGES];
export const HIGH_EDGES = UPPER_EDGES;
/** Suites a floor holds with a given set of edges: one column each side. */
/** Suites whose door is on a north-south... no: on an east-west wall: the back corners (doors on the cross hall) and the south row. */
type HSuite = { x0: number; x1: number; y0: number; y1: number; doorX: number; doorY: number; face: "n" | "s" };
const hs = (x0: number, x1: number, back: boolean): HSuite => back
  ? { x0, x1, y0: 1, y1: BACK.wall2 - 1, doorX: Math.floor((x0 + x1) / 2), doorY: BACK.wall2, face: "s" }
  : { x0, x1, y0: SOUTH_HALL_Y1 + 1, y1: H - 2, doorX: Math.floor((x0 + x1) / 2), doorY: SOUTH_HALL_Y1, face: "n" };
// the corner lots are cut in two (user, Dec 16): small shops right in the building's corners
// cut in half, then in half again: four little lots in each corner
const quarters = (x0: number, back: boolean) => [0, 1, 2, 3].map((k) => hs(X(x0 + k * 7), X(x0 + k * 7 + 5), back));
const BACK_CORNERS: HSuite[] = [...quarters(1, true), hs(X(29), X(41), true), hs(X(43), X(56), true), hs(X(172), X(184), true), hs(X(186), X(199), true), ...quarters(200, true)];
const SOUTH_SIDES: HSuite[] = [...quarters(1, false), hs(X(29), X(41), false), hs(X(43), X(55), false), hs(X(57), X(84), false), hs(X(144), X(171), false), hs(X(173), X(185), false), hs(X(187), X(199), false), ...quarters(200, false)];
const SOUTH_MIDDLE: HSuite[] = [hs(X(86), X(113), false), hs(X(115), X(142), false)];
// in the lobby the two south units nearest the street doors run out toward them, so the doors are not flanked by
// big empty passages (user, Dec 17: "corner lobby offices should extend more out toward the front doors")
const LOBBY_SOUTH_SIDES: HSuite[] = SOUTH_SIDES.map((h) => (h.x0 === X(57) ? hs(X(57), X(98), false) : h.x0 === X(144) ? hs(X(130), X(171), false) : h));
const hSuites = (edges: readonly number[]) => [...BACK_CORNERS, ...(edges === LOBBY_EDGES ? LOBBY_SOUTH_SIDES : SOUTH_SIDES), ...(edges === LOBBY_EDGES ? [] : SOUTH_MIDDLE)];
/** The suites on an east-west wall, for the room map. */
export const hSuiteRects = (lobby: boolean) => hSuites(lobby ? LOBBY_EDGES : UPPER_EDGES);
export const suitesFor = (edges: readonly number[]) => 4 * rowsOf(edges).length + SPLIT_ROWS.length * 4 + hSuites(edges).length;
/**
 * The rows at the ends of each block of four (next to a hall) are cut front-to-back (user, Dec 16): the front half
 * keeps its door on its walkway, the back half gets its own door on the other side (inner: the service walkway;
 * outer: the hall beside it). Each half sells separately.
 */
export const SPLIT_ROWS = [0, 3, 4, 7] as const;
/** Rows with a hall above them (their outer back halves open north); the others open south. */
const HALL_ABOVE = new Set<number>([0, 4]);
/** Where the dividing wall of a split row stands, or null if the row is not split. */
export function splitX(row: number, west: boolean, outer: boolean): number | null {
  if (!(SPLIT_ROWS as readonly number[]).includes(row)) return null;
  if (outer) return west ? X(18) : W - 1 - X(18);
  const f = frontX(row, true);
  const m = Math.floor((BACK_X0 + f) / 2);
  return west ? m : W - 1 - m;
}
/** The corner showrooms now line up with the walkway wall. */
const SHOW_X0 = WALK_X0;
const SHOW_X1 = WALK_X1;
/** Shop doorways are wide: five tiles of sliding glass, not an office door. */
export const DOOR_HALF = 2;
const COUNTER_DEPTH_BASE = 10;
const VEHICLES_COUNTER_DEPTH = 6;
const KEEPER_DEPTH = 13;
const COUNTER_HALF = 8;

export const PLATE = {
  width: W, height: H, walkX0: WALK_X0, walkX1: WALK_X1, showX0: SHOW_X0, showX1: SHOW_X1,
  outerX0: OUTER_X0, backX0: BACK_X0, backX1: BACK_X1, outerX1: OUTER_X1,
  backWall: BACK.wall1, frontWall: BACK.wall2, upperEdges: UPPER_EDGES, lobbyEdges: LOBBY_EDGES,
} as const;

// 11 and 12 are the first residential floors (homes are zoned from floor 11 up)
export const OPEN_TOWER_FLOOR_IDS = ["02", "03", "04", "05", "06", "07", "09", "11", "12", "13", "14", "15", "16", "17"] as const;
export const isOpenTowerFloor = (id: string) => (OPEN_TOWER_FLOOR_IDS as readonly string[]).includes(id);

/**
 * The lobby's units (index 0-4 west column north to south, 5-9 east). Occupied spaces sit toward the front, vacant ones toward the back;
 * the two corner units by the street are showrooms. These shops moved down from the upper floors, whose old suites now stand vacant.
 */
const BASE_LOBBY_SHOPS: ReadonlyArray<{ index: number; id: string; name: string; type: "shop" | "service" | "office" }> = [
  // as on the approved plan: west SHADOW SPACE, for rent, BANK, for rent, ELECTRONICS showroom; east RESTAURANT, three for rent, FURNITURE showroom
  // seven units a side now (indexes 0-6 west, 7-13 east); occupied ones toward the street, vacant ones toward the back
  // eight inner units a side (0-7 west, 8-15 east); occupied ones toward the street
  { index: 5, id: "01-pablo-corp-real-estate", name: "Shadow Space", type: "office" },
  { index: 6, id: "01-banco-ombra", name: "Banco Ombra", type: "service" },
  { index: 7, id: "01-electronics", name: "Electronics", type: "shop" },
  { index: 14, id: "01-common-table-67", name: "Common Table 67", type: "shop" },
  { index: 15, id: "01-furniture", name: "Furniture", type: "shop" },
];
/**
 * Consolidation (user, Dec 16): every company that can be moves down to the lobby, the clinic included. The rest
 * (no repeats: second shops of a trade are closed). Floors 2 and up stand vacant, ready to rent.
 * Businesses keep their ids, so their staff and records follow them.
 */
// no repeats (user, Dec 16): one shop per trade, and every business fits in the lobby, the Hostel included
const STAY_ON_02 = new Set<string>();
/** Second shops of a trade already open: closed, so no trade repeats. */
const CLOSED = new Set(["05-antique", "05-phone"]);
/** Shops that closed (repeated trades): their staff are out of work, not deleted. */
export const CLOSED_UNITS: ReadonlySet<string> = CLOSED;
const ALREADY_IN_LOBBY = new Set(["02-common-table-67", "02-banco-ombra", "02-pablo-corp-real-estate", "02-furniture", "03-office-equipment"]);
/** Lobby slots in the order they fill: the clinic and pharmacy right off the elevators, then the inner suites, then the rest. */
// ORIGINAL PAINT (the Vespa store) takes the big unit right of the street doors as you walk in (east), across the doors from
// the owner's Picasso office on the left (user, Dec 18: "they should sit opposite side of the entrance doors to Picasso")
const LOBBY_PINS: Record<string, number> = { "02-lumen-care-clinic": 2, "02-third-shift-pharmacy": 10, "06-vehicles": 67 };
const lobbyMoves = (() => {
  const taken = new Set<number>([...BASE_LOBBY_SHOPS.map((l) => l.index), ...Object.values(LOBBY_PINS)]);
  const order = Array.from({ length: suitesFor(LOBBY_EDGES) }, (_, i) => i).filter((i) => !taken.has(i));
  const out: Array<{ index: number; id: string; name: string; type: "shop" | "service" | "office" }> = [];
  for (const b of SHADOW_TOWER.businesses) {
    if (STAY_ON_02.has(b.id) || ALREADY_IN_LOBBY.has(b.id) || CLOSED.has(b.id)) continue;
    const index = LOBBY_PINS[b.id] ?? order.shift();
    if (index === undefined) continue;
    out.push({ index, id: b.id, name: b.name, type: b.type as "shop" | "service" | "office" });
  }
  return out;
})();
export const LOBBY_SHOPS: ReadonlyArray<{ index: number; id: string; name: string; type: "shop" | "service" | "office" }> = [...BASE_LOBBY_SHOPS, ...lobbyMoves];
/** Businesses from higher floors placed on the Mezzanine, by suite index. */
const ON_02: ReadonlyMap<number, string> = (() => {
  const m = new Map<number, string>();
  const used = new Set<number>(SHADOW_TOWER.businesses.filter((b) => b.slotId.startsWith("02-") && STAY_ON_02.has(b.id)).map((b) => Number(b.slotId.slice(3)) - 1));
  let i = 0;
  for (const id of STAY_ON_02) {
    const b = SHADOW_TOWER.businesses.find((x) => x.id === id);
    if (!b || b.slotId.startsWith("02-")) continue;
    while (used.has(i)) i++;
    m.set(i, id); used.add(i);
  }
  return m;
})();
const findBusiness = (id: string) => SHADOW_TOWER.businesses.find((b) => b.id === id);
/** The business drawn in a suite: lobby-bound and relocated ones are drawn at their new home, not their old slot. */
/** Suites roomy enough for staff blocks or a shop, by geometry alone, in plate order. */
export function roomySuites(floorId: string): number[] {
  return Array.from({ length: suitesFor(UPPER_EDGES) }, (_, i) => unitGeom(i))
    .filter((u) => Math.max(u.x1 - u.x0, u.y1 - u.y0) >= 20 && Math.min(u.x1 - u.x0, u.y1 - u.y0) >= 12)
    .map((u) => u.index);
}
/** The corner store the out-of-work founder opened on 11, right after the six staff blocks. */
const CORNER_INDEX = 6;
export function businessAt(floorId: string, index: number) {
  if (floorId === "11" && index === roomySuites("11")[CORNER_INDEX]) return { ...CORNER_STORE, slotId: `11-${String(index + 1).padStart(2, "0")}` } as unknown as ReturnType<typeof findBusiness>;
  if (floorId === "02" && ON_02.has(index)) return SHADOW_TOWER.businesses.find((b) => b.id === ON_02.get(index));
  const slotId = `${floorId}-${String(index + 1).padStart(2, "0")}`;
  const slot = SHADOW_TOWER.slots.find((s) => s.id === slotId);
  const found = slot?.businessId ? SHADOW_TOWER.businesses.find((b) => b.id === slot.businessId) : undefined;
  if (!found) return undefined;
  if (MOVED_TO_LOBBY.has(found.id) || CLOSED.has(found.id)) return undefined;
  if (!found.slotId.startsWith("02-") && STAY_ON_02.has(found.id)) return undefined;
  return found;
}
/** The names of the businesses a floor holds now (for the directory boards). */
export const floorBusinessNames = (floorId: string): string[] => floorId === "01"
  ? LOBBY_SHOPS.map((l) => l.name)
  : Array.from({ length: suitesFor(UPPER_EDGES) }, (_, i) => businessAt(floorId, i)?.name).filter((n): n is string => !!n);

/** Businesses that now live in the lobby; their old suites upstairs are drawn vacant. */
export const MOVED_TO_LOBBY: ReadonlySet<string> = new Set([...ALREADY_IN_LOBBY, ...lobbyMoves.map((l) => l.id)]);

/** The sliding glass panels across a suite's doorway: they part when someone walks up and close behind them. */
/** Vacant suites are locked: a keycard (`card:suite:<id>`) comes with a lease, a purchase, or a SHADOW SPACE tour. */
export const suiteKey = (id: string) => `suite:${id}`;
export function suiteDoors(id: string, x: number, doorY: number, locked = false, horizontal = false, half = DOOR_HALF, room?: { x0: number; y0: number; x1: number; y1: number }): SimProp[] {
  return Array.from({ length: half * 2 + 1 }, (_, k): SimProp => ({ id: `slide-${id}-${k}`, kind: "glass-door", sprite: horizontal ? "slidedoor-h" : "slidedoor-v", x: horizontal ? x - half + k : x, y: horizontal ? doorY : doorY - half + k, solid: true, interaction: "door", open: false, auto: true, ...(locked ? { lock: { method: "keycard" as const, key: suiteKey(id), ...(room ? { exitRect: room } : {}) } } : {}) }));
}

/** A lit store sign over a suite's door, with the business's name (not solid: it hangs above you). */
export const nameSign = (u: UnitGeom, id: string, type: string, name: string): SimProp => ({ id: `namesign-${id}`, kind: "sign", sprite: `namesign-${u.face}-${type}-${name}`, x: u.doorX, y: u.doorY, solid: false });

export type UnitGeom = { index: number; west: boolean; outer: boolean; /** which way the door faces out of the suite */ face: "e" | "w" | "n" | "s"; x0: number; x1: number; y0: number; y1: number; doorX: number; doorY: number };
/**
 * A unit's interior and its door. Index 0..per-1 are the west inner suites north to south, per..2per-1 the east inner
 * suites, then the outer suites behind the service walkways (west, then east), then the suites with doors on an
 * east-west wall: the four back corners and the south row.
 */
export function unitGeom(index: number, edges: readonly number[] = UPPER_EDGES): UnitGeom {
  const rows = rowsOf(edges);
  const per = rows.length;
  if (index < 2 * per) {
    const west = index < per;
    const row = index % per;
    const y0 = rows[row][0] + 1, y1 = rows[row][1] - 1;
    const f = frontX(row, west);
    // a split row keeps its front half on the main walkway; the back half is its own suite (below)
    const m = splitX(row, west, false);
    return { index, west, outer: false, face: west ? "e" : "w", x0: west ? (m ?? BACK_X0) + 1 : f + 1, x1: west ? f - 1 : (m ?? BACK_X1) - 1, y0, y1, doorX: f, doorY: Math.floor((y0 + y1) / 2) };
  }
  if (index < 4 * per) {
    const k = index - 2 * per;
    const west = k < per;
    const row = k % per;
    const y0 = rows[row][0] + 1, y1 = rows[row][1] - 1;
    const m = splitX(row, west, true);
    return { index, west, outer: true, face: west ? "e" : "w", x0: west ? (m ?? 0) + 1 : OUTER_X1 + 1, x1: west ? OUTER_X0 - 1 : (m ?? W - 1) - 1, y0, y1, doorX: west ? OUTER_X0 : OUTER_X1, doorY: Math.floor((y0 + y1) / 2) };
  }
  // the back halves of the split rows: inner ones open onto the service walkway, outer ones onto the hall beside them
  const backs = SPLIT_ROWS.flatMap((row) => [true, false].flatMap((west) => [false, true].map((outer) => ({ row, west, outer }))));
  if (index < 4 * per + backs.length) {
    const { row, west, outer } = backs[index - 4 * per];
    const [r0, r1] = rows[row];
    const y0 = r0 + 1, y1 = r1 - 1;
    const m = splitX(row, west, outer)!;
    if (!outer) return { index, west, outer: false, face: west ? "w" : "e", x0: west ? BACK_X0 + 1 : m + 1, x1: west ? m - 1 : BACK_X1 - 1, y0, y1, doorX: west ? BACK_X0 : BACK_X1, doorY: Math.floor((y0 + y1) / 2) };
    const x0 = west ? 1 : m + 1, x1 = west ? m - 1 : W - 2;
    const north = HALL_ABOVE.has(row);
    return { index, west, outer: true, face: north ? "n" : "s", x0, x1, y0, y1, doorX: Math.floor((x0 + x1) / 2), doorY: north ? r0 : r1 };
  }
  const h = hSuites(edges)[index - 4 * per - backs.length] ?? hSuites(edges)[0];
  return { index, west: false, outer: true, face: h.face, x0: h.x0, x1: h.x1, y0: h.y0, y1: h.y1, doorX: h.doorX, doorY: h.doorY };
}
/** The step from a suite's door into the suite, and along the door's wall. */
export const inward = (u: UnitGeom): [number, number] => (u.face === "e" ? [-1, 0] : u.face === "w" ? [1, 0] : u.face === "n" ? [0, 1] : [0, -1]);
const horizontalDoor = (u: UnitGeom) => u.face === "n" || u.face === "s";
/** Narrow lots get a narrower door (three panels). */
export const doorHalf = (u: UnitGeom) => (u.x1 - u.x0 < 10 ? 1 : DOOR_HALF);

/** Where a shop front is glass: the walkway walls, the outer suites' fronts on the service walkways, and the east-west fronts. "v" runs north-south, "h" east-west. */
export function glassFrontAt(x: number, y: number, lobby: boolean): "v" | "h" | null {
  const edges = lobby ? LOBBY_EDGES : UPPER_EDGES;
  const y0 = edges[0], y1 = edges[edges.length - 1];
  if ((x === OUTER_X0 || x === OUTER_X1) && y > y0 && y < y1 && !inMidHall(y)) return "v";
  // the back halves' fronts: on the service walkway (inner) and on the halls (outer)
  for (const [k, [a, b]] of rowsOf(edges).entries()) {
    if (!(SPLIT_ROWS as readonly number[]).includes(k)) continue;
    if ((x === BACK_X0 || x === BACK_X1) && y > a && y < b) return "v";
    const hy = HALL_ABOVE.has(k) ? a : b;
    if (y === hy && ((x > 0 && x < X(18)) || (x > W - 1 - X(18) && x < W - 1))) return "h";
  }
  const fw = frontAtY(y, true, edges), fe = frontAtY(y, false, edges);
  if ((x === fw || x === fe) && !rowsOf(edges).some(([a, b]) => y === a || y === b)) return "v";
  if ((y === BACK.wall2 || y === SOUTH_HALL_Y1) && hSuites(edges).some((h) => h.doorY === y && x > h.x0 && x < h.x1)) return "h";
  return null;
}

/** A private office room against a unit's outer wall: walls on the plate, a gap where its door goes. */
export type OfficeRoom = { x0: number; y0: number; x1: number; y1: number; doorX: number; doorY: number };
export function officeRoom(u: UnitGeom): OfficeRoom {
  const y0 = u.doorY - OFFICE.width / 2, y1 = u.doorY + OFFICE.width / 2;
  return u.west
    ? { x0: u.x0 + 1, y0, x1: u.x0 + 1 + OFFICE.depth, y1, doorX: u.x0 + 1 + OFFICE.depth, doorY: u.doorY }
    : { x0: u.x1 - 1 - OFFICE.depth, y0, x1: u.x1 - 1, y1, doorX: u.x1 - 1 - OFFICE.depth, doorY: u.doorY };
}

/**
 * A shop's fit-out (user, Dec 16): a real wall across the suite with a STAFF ONLY door (the back of house: stock,
 * the manager's office), a countertop a little forward of it with a worker's path between, a gap in the counter where
 * the keeper serves, and stools for the trades where you sit (food and drink).
 */
const SEATED_TRADES = /restaurant|cafe|tea|common table|liquor|fish|bar/i;
export type ShopFit = { wall: Array<[number, number]>; door: [number, number]; doors: Array<[number, number]>; counter: Array<[number, number]>; stools: Array<[number, number]>; keeper: [number, number] };
/** Lumen Care Clinic is deeper: a waiting room and the medicine counter up front, the ward (curtained beds) behind. */
export const CLINIC_NAME = "Lumen Care Clinic";
const CLINIC_COUNTER_DEPTH = 18;
const shopDepth = (name: string): number => (name === CLINIC_NAME ? CLINIC_COUNTER_DEPTH : name === "Vehicles" ? VEHICLES_COUNTER_DEPTH : COUNTER_DEPTH_BASE);
export function shopFit(u: UnitGeom, name = ""): ShopFit {
  // ORIGINAL PAINT keeps its counter shallow so the garage behind it is large (user, Dec 19: "a show room and a large garage")
  const COUNTER_DEPTH = shopDepth(name);
  const [ix, iy] = inward(u);
  const hz = horizontalDoor(u);
  const at = (along: number, depth: number): [number, number] => (hz ? [along, u.doorY + iy * depth] : [u.doorX + ix * depth, along]);
  const lo = hz ? u.x0 : u.y0, hi = hz ? u.x1 : u.y1, mid = hz ? u.doorX : u.doorY;
  const wall: Array<[number, number]> = [], counter: Array<[number, number]> = [], stools: Array<[number, number]> = [];
  // the clinic's ward opening is three tiles wide and its counter gap five, with the keeper standing behind the counter
  // beside it, so patients walk out of the ward without anyone in the way (user, Dec 17: "exits and entrances need to
  // be larger and realistic"); shops keep a one-tile STAFF ONLY door and a three-tile gap
  // every shop now (user, Dec 17: "staff should not block back rooms", "make entrances and exits larger"): a three-tile
  // back door, a five-tile counter gap, and the keeper serving from behind the counter beside the gap, never in it
  const doorHalf = 1, gapHalf = 2;
  for (let a = lo; a <= hi; a++) {
    if (Math.abs(a - mid) > doorHalf) wall.push(at(a, COUNTER_DEPTH));
    if (a > lo && a < hi && Math.abs(a - mid) > gapHalf) {
      counter.push(at(a, COUNTER_DEPTH - 2));
      if (SEATED_TRADES.test(name) && (a - lo) % 2 === 0) stools.push(at(a, COUNTER_DEPTH - 3));
    }
  }
  const doors: Array<[number, number]> = [];
  for (let a = mid - doorHalf; a <= mid + doorHalf; a++) doors.push(at(a, COUNTER_DEPTH));
  return { wall, door: at(mid, COUNTER_DEPTH), doors, counter, stools, keeper: at(Math.max(lo + 1, mid - gapHalf - 1), COUNTER_DEPTH - 1) };
}
/** A clinic position: `along` the suite's door wall, `depth` tiles in from the door. */
function clinicAt(u: UnitGeom, along: number, depth: number): [number, number] {
  const [ix, iy] = inward(u);
  return horizontalDoor(u) ? [along, u.doorY + iy * depth] : [u.doorX + ix * depth, along];
}
/** The ward's beds (along the two side walls, five a side), each behind its own curtains. The first is the recovery bed. */
export function clinicBeds(u: UnitGeom): Array<[number, number]> {
  const hz = horizontalDoor(u);
  const lo = hz ? u.x0 : u.y0, hi = hz ? u.x1 : u.y1;
  const out: Array<[number, number]> = [];
  for (const side of [hi - 2, lo + 2]) for (const d of [22, 26, 30, 34, 38]) out.push(clinicAt(u, side, d));
  return out;
}
/**
 * Lumen Care Clinic: a waiting room (sofas, chairs, a low table, VEND KING, a BANCO OMBRA machine and a payphone),
 * the medicine counter, and the ward behind it: curtained beds along both walls and the doctors' desk.
 */
export function clinicProps(u: UnitGeom, id: string): SimProp[] {
  const hz = horizontalDoor(u);
  const lo = hz ? u.x0 : u.y0, hi = hz ? u.x1 : u.y1, mid = hz ? u.doorX : u.doorY;
  const at = (a: number, d: number) => clinicAt(u, a, d);
  const faceLo = hz ? "e" : "s", faceHi = hz ? "w" : "n";
  const P = (pid: string, kind: string, sprite: string, [x, y]: [number, number], extra: Partial<SimProp> = {}): SimProp => ({ id: `${pid}-${id}`, kind, sprite, x, y, solid: true, ...extra });
  const props: SimProp[] = [];
  // waiting room machines along one wall, facing into the room
  props.push(P("clinic-vend", "vending", `vending-lobby-${faceLo}`, at(lo + 1, 3), { interaction: "vending" }));
  props.push(P("clinic-atm", "atm", `atm-lobby-${faceLo}`, at(lo + 1, 6), { interaction: "atm" }));
  props.push(P("clinic-phone", "payphone", `payphone-lobby-${faceLo}`, at(lo + 1, 9), { interaction: "payphone" }));
  props.push(P("clinic-plant", "plant", "plant-west", at(lo + 1, 12)));
  props.push(P("clinic-cooler", "cooler", "cooler", at(lo + 1, 14), { interaction: "cooler" }));
  // sofas along the other wall and a row of chairs facing them, a low table between
  for (const d of [4, 8, 12]) props.push(P(`clinic-sofa-${d}`, "seating", hz ? "sofa-west" : "sofa-south", at(hi - 1, d)));
  for (const d of [4, 6, 10, 12]) props.push(P(`clinic-chair-${d}`, "seating", hz ? "chair-east" : "chair-north", at(hi - 5, d)));
  props.push(P("clinic-table", "table", "table-low", at(hi - 3, 8)));
  // the medicine counter (every tile sells), the gap where the keeper serves
  const f = shopFit(u, CLINIC_NAME);
  f.counter.forEach(([x, y], k) => props.push({ id: `countertop-${id}-${k}`, kind: "counter", sprite: "countertop", x, y, solid: true, interaction: "medicine" }));
  // the ward door: patients and staff, never locked (you have to be able to walk out after you wake up)
  f.doors.forEach(([x, y], k) => props.push({ id: k === 1 ? `warddoor-${id}` : `warddoor-${id}-${k}`, kind: "glass-door", sprite: hz ? "staff-door-h" : "staff-door-v", x, y, solid: true, interaction: "door", open: false, auto: true }));
  // the ward: beds along both walls, curtains between them, the doctors' desk at the far end
  clinicBeds(u).forEach(([x, y], k) => props.push({ id: k === 0 ? "bed-clinic-lobby" : `bed-clinic-${id}-${k}`, kind: "bed", sprite: "bed-hostel", x, y, solid: k !== 0, ...(k === 0 ? {} : { interaction: "iv" as const }) }));
  const curtain = hz ? "curtain-v" : "curtain-h";
  void curtain;
  for (const d of [20, 24, 28, 32, 36, 40]) for (const [a0, a1] of [[lo + 1, lo + 4], [hi - 4, hi - 1]]) for (let a = a0; a <= a1; a++) {
    props.push(P(`clinic-curtain-${d}-${a}`, "curtain", hz ? "curtain-h" : "curtain-v", at(a, d), { solid: true }));
  }
  props.push(P("clinic-desk", "desk", "reception-desk", at(mid, 39)));
  props.push(P("clinic-desk-chair", "seating", hz ? "chair-north" : "chair-east", at(mid, 40)));
  return props;
}
/** The back-of-house behind a shop's STAFF ONLY wall (anyone back there can always get out). */
function backOfHouse(u: UnitGeom, door: [number, number]) {
  const [ix, iy] = inward(u);
  if (horizontalDoor(u)) return iy > 0 ? { x0: u.x0, x1: u.x1, y0: door[1] + 1, y1: u.y1 } : { x0: u.x0, x1: u.x1, y0: u.y0, y1: door[1] - 1 };
  return ix > 0 ? { x0: door[0] + 1, x1: u.x1, y0: u.y0, y1: u.y1 } : { x0: u.x0, x1: door[0] - 1, y0: u.y0, y1: u.y1 };
}
/**
 * Floor models (user, Dec 18: "all items should go to their respective stores for sale; floor model units for all items
 * displayed but not able to be used at the stores, except arcade cabinet games"): one of every piece a shop ships stands
 * on its sales floor, in rows either side of the aisle from the door to the counter. Look, don't touch: no interaction,
 * just a FLOOR MODEL plate on walk-up. The arcade cabinet is the exception: it takes a coin and plays.
 */
export const ARCADE_PLAY_FIAT = 5;
export function floorModelProps(u: UnitGeom, id: string, name: string): SimProp[] {
  if (name === "Vehicles") return scooterShowroom(u, id);
  const pieces = tradeFor(name).stock.filter((s) => s.use?.startsWith("ship:")).map((s) => ({ name: s.name, item: catalogItem(s.use!.slice(5)) })).filter((p) => p.item);
  if (!pieces.length) return [];
  const [ix, iy] = inward(u);
  const hz = horizontalDoor(u);
  const at = (a: number, d: number): [number, number] => (hz ? [a, u.doorY + iy * d] : [u.doorX + ix * d, a]);
  const lo = hz ? u.x0 : u.y0, hi = hz ? u.x1 : u.y1, mid = hz ? u.doorX : u.doorY;
  const spots: Array<[number, number]> = [];
  for (const d of [3, 6]) for (let a = lo + 1; a <= hi - 1; a += 2) if (Math.abs(a - mid) > 3) spots.push(at(a, d));
  const face = hz ? (iy > 0 ? "n" : "s") : (ix > 0 ? "w" : "e");
  return pieces.slice(0, spots.length).map((p, k): SimProp => {
    const it = p.item!;
    const [x, y] = spots[k];
    const sprite = /^(atm|vending|payphone)/.test(it.sprite) ? `${it.sprite}-${face}` : it.sprite;
    const arcade = it.type === "arcade";
    return { id: `floormodel-${id}-${k}`, kind: it.kind, sprite, x, y, solid: it.solid, plate: arcade ? `ARCADE · ƒ${ARCADE_PLAY_FIAT} A PLAY` : `FLOOR MODEL · ${p.name}`, ...(arcade ? { interaction: "arcade" as const } : {}) };
  });
}
/**
 * ORIGINAL PAINT's showroom (the user's real Vespa store): every 150 on the floor in two angled rows either side of the
 * aisle, the gas 150s up front by the glass and the electrics behind, each with its plate. Floor models: not rideable.
 */
function scooterShowroom(u: UnitGeom, id: string): SimProp[] {
  const rides = tradeFor("Vehicles").stock.filter((s) => s.use?.startsWith("ride:") && onSale(s));
  const eng = (r: (typeof rides)[number]) => r.use!.split(":")[2] ?? "";
  const gas = rides.filter((r) => eng(r) === "gas"), carts = rides.filter((r) => eng(r) === "cart"), elec = rides.filter((r) => eng(r) !== "gas" && eng(r) !== "cart");
  const [ix, iy] = inward(u);
  const hz = horizontalDoor(u);
  const at = (a: number, d: number): [number, number] => (hz ? [a, u.doorY + iy * d] : [u.doorX + ix * d, a]);
  const lo = hz ? u.x0 : u.y0, hi = hz ? u.x1 : u.y1, mid = hz ? u.doorX : u.doorY;
  const out: SimProp[] = [];
  const row = (list: typeof rides, d: number) => {
    const spots: number[] = [];
    for (let a = lo + 2; a <= hi - 2; a += 3) if (Math.abs(a - mid) > 3) spots.push(a);
    list.slice(0, spots.length).forEach((r, k) => {
      const [x, y] = at(spots[k], d);
      const [, paint, eng] = r.use!.split(":");
      out.push({ id: `floormodel-${id}-${d}-${k}`, kind: "decor", sprite: `scooter-${paint}_${eng === "gas" || eng === "apegas" ? "gas" : "electric"}_${eng === "cart" ? "cart" : eng?.startsWith("ape") ? "ape" : ""}`, x, y, solid: true, plate: `FLOOR MODEL · ${r.name}` });
    });
  };
  // the showroom in front of the shallow counter: gas 150s and the golf carts by the glass, the electrics behind
  row([...gas, ...carts], 2); row(elec, 4);
  return [...out, ...garageBays(u, id)];
}
/**
 * The garage behind ORIGINAL PAINT's counter (user, Dec 19: "a large garage with motorcycle bays that hoist the bikes up
 * to be worked on"): a row of hoists along the back wall, the aisle from the STAFF ONLY door kept clear. Each bay starts
 * empty; the sim raises whoever's scooter is in for service that hour (data/garage.ts). Mechanics work in front of them.
 */
export const HOIST_PREFIX = "hoist-";
export function garageBays(u: UnitGeom, id: string): SimProp[] {
  const [ix, iy] = inward(u);
  const hz = horizontalDoor(u);
  const depth = (hz ? u.y1 - u.y0 : u.x1 - u.x0) + 1;
  const back = depth - 2; // one tile off the back wall
  if (back <= VEHICLES_COUNTER_DEPTH + 2) return [];
  const at = (a: number, d: number): [number, number] => (hz ? [a, u.doorY + iy * d] : [u.doorX + ix * d, a]);
  const lo = hz ? u.x0 : u.y0, hi = hz ? u.x1 : u.y1, mid = hz ? u.doorX : u.doorY;
  const out: SimProp[] = [];
  let k = 0;
  for (let a = lo + 3; a <= hi - 3; a += 5) {
    if (Math.abs(a - mid) <= 3) continue;
    const [x, y] = at(a, back);
    out.push({ id: `${HOIST_PREFIX}${id}-${k}`, kind: "decor", sprite: "hoist-empty", x, y, solid: true, plate: "SERVICE BAY", interaction: "bay" });
    k += 1;
  }
  return out;
}
/**
 * Every shop looks like its trade (user, Dec 22: "we need to upgrade our art"): stocked shelves along the wall behind the
 * counter and down both side walls of the sales floor, and tables of goods (or tables to eat at) in front. The shelves are
 * hung flat on the walls and never block a tile.
 */
export function goodsProps(u: UnitGeom, id: string, name: string): SimProp[] {
  const kind = goodsFor(name), depth = shopDepth(name);
  const [ix, iy] = inward(u), hz = horizontalDoor(u);
  const at = (a: number, d: number): [number, number] => (hz ? [a, u.doorY + iy * d] : [u.doorX + ix * d, a]);
  const lo = hz ? u.x0 : u.y0, hi = hz ? u.x1 : u.y1, mid = hz ? u.doorX : u.doorY;
  const out: SimProp[] = [];
  const run = (pid: string, len: number, [x, y]: [number, number], face: Face) => { if (len > 0) out.push({ id: `goods-${pid}-${id}`, kind: "decor", sprite: goodsSprite(kind, len, face), x, y, solid: false }); };
  // behind the counter, looking out at the door
  const out_: Face = hz ? (iy > 0 ? "n" : "s") : (ix > 0 ? "w" : "e");
  run("back-a", mid - 2 - lo + 1, at(lo, depth - 1), out_);
  run("back-b", hi - (mid + 2) + 1, at(mid + 2, depth - 1), out_);
  // the side walls of the sales floor, from the window to the counter
  const n = depth - 4, d0 = (hz ? iy : ix) > 0 ? 1 : n;
  run("side-a", n, at(lo, d0), hz ? "e" : "s");
  run("side-b", n, at(hi, d0), hz ? "w" : "n");
  // tables on the sales floor, the aisle to the counter kept wide
  const seated = SEATED_TRADES.test(name);
  if ((seated || hasTables(kind)) && !floorModelProps(u, id, name).length && depth === COUNTER_DEPTH_BASE) {
    let k = 0;
    for (const d of [3, 5]) for (let a = lo + 3; a <= hi - 3; a += 4) {
      if (Math.abs(a - mid) <= 3) continue;
      const [x, y] = at(a, d);
      out.push({ id: `goodstable-${id}-${k}`, kind: "table", sprite: seated ? "goodstable-dine" : `goodstable-${kind}-${hz ? "h" : "v"}`, x, y, solid: true });
      k += 1;
    }
  }
  return out;
}
/**
 * Banco Ombra's vault (user, Dec 23: "the bank should have a vault as well"): the whole back of the bank is a strongroom.
 * Safe deposit boxes line three walls, viewing tables stand by the door and at the far end, and the bank's own gold and
 * cash sit behind bars either side of the aisle. Only box holders get past the round door (data/vault.ts).
 */
export const BANK_NAME = "Banco Ombra";
export function vaultProps(u: UnitGeom, id: string): SimProp[] {
  const [ix, iy] = inward(u), hz = horizontalDoor(u), D0 = shopDepth(BANK_NAME);
  const at = (a: number, d: number): [number, number] => (hz ? [a, u.doorY + iy * d] : [u.doorX + ix * d, a]);
  const lo = hz ? u.x0 : u.y0, hi = hz ? u.x1 : u.y1, mid = hz ? u.doorX : u.doorY;
  const back = hz ? u.y1 - u.y0 + 1 : u.x1 - u.x0 + 1, grows = (hz ? iy : ix) > 0;
  const out: SimProp[] = [];
  const P = (pid: string, sprite: string, [x, y]: [number, number], solid: boolean, more: Partial<SimProp> = {}) => { out.push({ id: `vault-${pid}-${id}`, kind: "decor", sprite, x, y, solid, ...more }); };
  const side = back - D0 - 3;
  if (side < 12) return out;
  P("boxes-a", `vault-boxes-${side}-${hz ? "e" : "s"}`, at(lo, grows ? D0 + 2 : D0 + 1 + side), false);
  P("boxes-b", `vault-boxes-${side}-${hz ? "w" : "n"}`, at(hi, grows ? D0 + 2 : D0 + 1 + side), false);
  P("boxes-c", `vault-boxes-${hi - lo - 1}-${hz ? (iy > 0 ? "n" : "s") : (ix > 0 ? "w" : "e")}`, at(lo + 1, back), false);
  // your box: opened on a viewing table, two by the door and one at the far end
  for (const [k, a, d] of [[0, mid - 5, D0 + 4], [1, mid + 5, D0 + 4], [2, mid, back - 3]] as const) P(`table-${k}`, "vault-table", at(a, d), true, { interaction: "vault", plate: "SAFE DEPOSIT BOXES" });
  // the bank's own: caged either side of the aisle
  const c0 = D0 + 8, c1 = back - 7;
  for (const s of [-1, 1]) {
    for (let d = c0; d <= c1; d++) P(`bars-${s}-${d}`, "cell-bars", at(mid + 2 * s, d), true, hz ? { face: "e" } : {});
    for (const d of [c0, c1]) for (let a = 3; a <= hi - mid - 2; a++) P(`cage-${s}-${d}-${a}`, "cell-bars", at(mid + a * s, d), true, hz ? {} : { face: "e" });
    let k = 0;
    for (let d = c0 + 2; d <= c1 - 2; d += 2) for (const a of [4, 6]) { if (mid + a * s >= hi || mid + a * s <= lo) continue; P(`hoard-${s}-${k}`, (k + (s > 0 ? 1 : 0)) % 3 === 2 ? "vault-cash" : "vault-gold", at(mid + a * s, d), true); k += 1; }
  }
  for (const [k, a, d] of [[0, lo + 2, D0 + 3], [1, hi - 2, D0 + 3]] as const) P(`lamp-${k}`, "floorlamp", at(a, d), true, { kind: "lamp" });
  // a dark polished floor with brass inlay, crimson runners down the aisle, lamps over the aisle and over the gold: warm
  // pools in a cool room (user, Dec 23: "stylize it according to our art style notes")
  const span = back - D0, [cx, cy] = at(mid, D0 + 1 + Math.floor(span / 2)), deepX = hz ? hi - lo + 1 : span, deepY = hz ? span : hi - lo + 1;
  P("floor", `paving-vault-${deepX}x${deepY}`, [cx, cy], false);
  for (const [k, d] of [[0, D0 + 6], [1, D0 + 15], [2, D0 + 24]] as const) if (d + 4 < back) P(`rug-${k}`, `rug-garnet-${hz ? "3x8" : "8x3"}`, at(mid, d), false, { kind: "rug" });
  for (const [k, a, d] of [[0, mid, D0 + 8], [1, mid - 5, D0 + 14], [2, mid + 5, D0 + 14], [3, mid, D0 + 20], [4, mid, back - 3]] as const) P(`pendant-${k}`, "pendant", at(a, d), false, { kind: "light" });
  return out;
}
/** Banco Ombra's lobby suite, and a spot in its hall: `a` tiles along from the door, `d` tiles in. */
export const bankUnit = unitGeom(6, LOBBY_EDGES);
export function bankSpot(a: number, d: number): { x: number; y: number } {
  const [ix, iy] = inward(bankUnit);
  return horizontalDoor(bankUnit) ? { x: bankUnit.doorX + a, y: bankUnit.doorY + iy * d } : { x: bankUnit.doorX + ix * d, y: bankUnit.doorY + a };
}
/** The fit-out as props: the counter, stools, and the locked STAFF ONLY door (keycard staff:<business>). */
export function shopFitProps(u: UnitGeom, id: string, name: string): SimProp[] {
  if (name === CLINIC_NAME) return clinicProps(u, id);
  const f = shopFit(u, name);
  return [
    ...floorModelProps(u, id, name),
    ...goodsProps(u, id, name),
    ...f.counter.map(([x, y], k): SimProp => ({ id: `countertop-${id}-${k}`, kind: "counter", sprite: "countertop", x, y, solid: true })),
    ...f.stools.map(([x, y], k): SimProp => ({ id: `stool-${id}-${k}`, kind: "seating", sprite: "stool", x, y, solid: true })),
    ...(name === BANK_NAME ? vaultProps(u, id) : []),
    ...f.doors.map(([x, y], k): SimProp => name === BANK_NAME ? { id: `vaultdoor-${id}-${k}`, kind: "glass-door", sprite: `${k === 1 ? "vault-door" : "vault-gap"}-${horizontalDoor(u) ? "h" : "v"}`, x, y, solid: true, interaction: "door", open: false, auto: true, plate: "THE VAULT", lock: { method: "keycard", key: VAULT_LOCK, exitRect: backOfHouse(u, f.door) } } : ({ id: k === 1 ? `staffdoor-${id}` : `staffdoor-${id}-${k}`, kind: "glass-door", sprite: horizontalDoor(u) ? "staff-door-h" : "staff-door-v", x, y, solid: true, interaction: "door", open: false, auto: true, lock: { method: "keycard", key: `staff:${id}`, exitRect: backOfHouse(u, f.door) } })),
  ];
}

export function makePlateRows(offices: readonly OfficeRoom[] = [], lobby = false, occupied: ReadonlySet<number> = new Set()): string[] {
  const edges = lobby ? LOBBY_EDGES : UPPER_EDGES;
  const rows = Array.from({ length: H }, () => Array.from({ length: W }, () => "."));
  const set = (x: number, y: number, c: string) => { if (y >= 0 && y < H && x >= 0 && x < W) rows[y][x] = c; };
  for (let x = 0; x < W; x++) { set(x, 0, "#"); set(x, H - 1, "#"); }
  for (let y = 0; y < H; y++) { set(0, y, "#"); set(W - 1, y, "#"); }
  // the back strip's front wall (one opening by the restrooms), the short corridor's ends, and the back-corner suites
  for (let x = 0; x < W; x++) set(x, BACK.wall2, "#");
  for (let x = BACK.openX0; x <= BACK.openX1; x++) set(x, BACK.wall2, ".");
  for (const x of [BACK.x0, BACK.x1]) for (let y = 0; y <= BACK.wall2; y++) set(x, y, "#");
  // the inner suites' glass fronts on the main walkway, the service walkways behind them, and the thin walls
  // between suites; the cross hall (north) and the south hall link every walkway
  const top = edges[0], bottom = edges[edges.length - 1];
  // staggered glass fronts: each row's front, joined by short steps along the edges
  rowsOf(edges).forEach(([a, b], k) => { for (const west of [true, false]) for (let y = a; y <= b; y++) set(frontX(k, west), y, "#"); });
  for (const cx of [OUTER_X0, BACK_X0, BACK_X1, OUTER_X1]) for (let y = top; y <= bottom; y++) if (!inMidHall(y)) set(cx, y, "#");
  for (const e of edges) {
    // how far this edge reaches: to the further-out front of the rows on either side of it
    const ks = rowsOf(edges).map(([a, b], k) => (a === e || b === e ? k : -1)).filter((k) => k >= 0);
    const fw = Math.max(...ks.map((k) => frontX(k, true))), fe = Math.min(...ks.map((k) => frontX(k, false)));
    for (let x = 0; x <= fw; x++) if (x <= OUTER_X0 || x >= BACK_X0) set(x, e, "#");
    for (let x = fe; x < W; x++) if (x <= BACK_X1 || x >= OUTER_X1) set(x, e, "#");
  }
  // the walls that cut the split rows front to back
  rowsOf(edges).forEach(([a, b], k) => { for (const west of [true, false]) for (const outer of [false, true]) { const m = splitX(k, west, outer); if (m !== null) for (let y = a; y <= b; y++) set(m, y, "#"); } });
  // the south row: its front wall on the south hall and the walls between its suites (the lobby keeps its middle open)
  for (const h of hSuites(edges)) {
    for (let x = h.x0 - 1; x <= h.x1 + 1; x++) set(x, h.doorY, "#");
    for (let y = Math.min(h.y0, h.doorY); y <= Math.max(h.y1, h.doorY); y++) { set(h.x0 - 1, y, "#"); set(h.x1 + 1, y, "#"); }
  }
  for (let i = 0; i < suitesFor(edges); i++) {
    const u = unitGeom(i, edges);
    const dh = doorHalf(u);
    for (let d = -dh; d <= dh; d++) { if (horizontalDoor(u)) set(u.doorX + d, u.doorY, "+"); else set(u.doorX, u.doorY + d, "+"); }
  }
  for (const o of offices) {
    for (let x = o.x0; x <= o.x1; x++) { set(x, o.y0, "#"); set(x, o.y1, "#"); }
    for (let y = o.y0; y <= o.y1; y++) { set(o.x0, y, "#"); set(o.x1, y, "#"); }
    set(o.doorX, o.doorY, ".");
  }
  // the building core and the back rooms: real blocks on the plate, walls shared, a door tile on the front side
  for (const b of CORE_BLOCKS) {
    for (let x = b.x0; x <= b.x1; x++) { set(x, b.y0, "#"); set(x, b.y1, "#"); }
    for (let y = b.y0; y <= b.y1; y++) { set(b.x0, y, "#"); set(b.x1, y, "#"); }
    // restrooms are open to everyone; every other block is entered through a prop (elevator, stairs, keycard door)
    if (hasDoorTile(b)) set(b.doorX, b.doorY, "+");
  }
  {
    // occupied suites get their back-of-house wall, with a STAFF ONLY door (a prop) in it
    for (let i = 0; i < suitesFor(edges); i++) {
      if (lobby ? !LOBBY_SHOPS.some((l) => l.index === i) : !occupied.has(i)) continue;
      const f = shopFit(unitGeom(i, edges), lobby ? LOBBY_SHOPS.find((l) => l.index === i)?.name : "");
      for (const [x, y] of f.wall) set(x, y, "#");
      for (const [x, y] of f.doors) set(x, y, "+");
    }
  }
  return rows.map((row) => row.join(""));
}

export type TowerFloorNpc = { id: string; displayName: string; x: number; y: number; businessId: string; type: string; name: string };

function unitInfo(floorId: string, index: number) {
  const g = unitGeom(index);
  const slotId = `${floorId}-${String(index + 1).padStart(2, "0")}`;
  return { ...g, slotId, business: businessAt(floorId, index) };
}

/** Machines and seats along the walkway walls, between the unit doors, so nobody crosses the plate for a snack or a seat. */
/**
 * The elevator banks are thick enough to hold the cabins (and the people riding in them); the other side of that
 * thickness, on the outer walls facing the ring walkway, is where the machines live: VEND KING, BANCO OMBRA and
 * payphones stand against it, with plants between, all facing away from the wall.
 */
export function coreMachines(floorId: string): SimProp[] {
  const xw = CORE.west.back - 1, xe = CORE.east.back + 1;
  const m = (id: string, kind: string, sprite: string, x: number, y: number, interaction?: SimProp["interaction"]): SimProp => ({ id: `${id}-${floorId}`, kind, sprite, x, y, solid: true, ...(interaction ? { interaction } : {}) });
  const y = (slot: number) => CORE.y0 + slot * CORE.pitch + CORE.pitch / 2;
  return [
    m("core-vend-w1", "vending", "vending-lobby", xw, y(0), "vending"),
    m("core-atm-w", "atm", "atm-lobby", xw, y(1), "atm"),
    m("core-vend-w2", "vending", "vending-lobby", xw, y(2), "vending"),
    m("core-atm-e", "atm", "atm-lobby", xe, y(0), "atm"),
    m("core-vend-e", "vending", "vending-lobby", xe, y(1), "vending"),
    m("core-phone-e", "payphone", "payphone-lobby", xe, y(2), "payphone"),
    ...[CORE.y0 + CORE.pitch, CORE.y0 + 2 * CORE.pitch].flatMap((py) => [
      m(`core-plant-w-${py}`, "plant", "plant-west", xw, py),
      m(`core-plant-e-${py}`, "plant", "plant-west", xe, py),
    ]),
  ];
}

export function wallFixtures(floorId: string, edges: readonly number[]): { props: SimProp[]; restSeats: Array<{ x: number; y: number }> } {
  const props: SimProp[] = [];
  const restSeats: Array<{ x: number; y: number }> = [];
  const mk = (id: string, kind: string, sprite: string, x: number, y: number, interaction?: SimProp["interaction"]): SimProp => ({ id: `${id}-${floorId}`, kind, sprite, x, y, solid: true, ...(interaction ? { interaction } : {}) });
  // a machine bay on every other wall between suites
  for (const e of edges.slice(1, -1).filter((e) => !MID_HALL.includes(e)).filter((_, k) => k % 2 === 0)) {
    for (const west of [true, false]) {
      // against the further-out front of the two rows the bay spans
      const x = west ? Math.max(frontAtY(e - 4, true, edges) ?? WALK_X0, frontAtY(e + 5, true, edges) ?? WALK_X0) + 1 : Math.min(frontAtY(e - 4, false, edges) ?? WALK_X1, frontAtY(e + 5, false, edges) ?? WALK_X1) - 1;
      const t = west ? "w" : "e";
      props.push(mk(`atm-${t}-${e}`, "atm", "atm-lobby", x, e - 4, "atm"));
      props.push(mk(`vend-${t}-${e}`, "vending", "vending-lobby", x, e - 2, "vending"));
      props.push(mk(`phone-${t}-${e}`, "payphone", "payphone-lobby", x, e + 2, "payphone"));
      props.push(mk(`bench-${t}-${e}`, "seating", west ? "bench-west" : "bench-east", x, e + 5));
      restSeats.push({ x, y: e + 5 });
    }
  }
  return { props, restSeats };
}

/** A home on a residential floor: who lives there and where their sofa and the room's middle are. */
export type HomeSuite = { householdId: string; slotId: string; rect: { x0: number; y0: number; x1: number; y1: number }; spots: Array<{ x: number; y: number }> };

const LIVING_LABELS: Record<string, string> = { "11": "Apartments", "12": "Apartments", "13": "Hotel", "14": "Hostel", "15": "Residences", "16": "Residences", "17": "Residences" };
/** A floor's name: from the tower data, or what the residential floors are used for. */
export const floorLabel = (floorId: string) => floorId === "B1" ? "The Dock" : floorId === "B7" ? "The Tunnels" : SHADOW_TOWER.floors.find((f) => f.id === floorId)?.label ?? LIVING_LABELS[floorId] ?? `Floor ${Number(floorId)}`;

export function buildTowerFloor(floorId: string): { data: FloorData; npcs: TowerFloorNpc[]; homes: HomeSuite[] } {
  if (!isOpenTowerFloor(floorId)) throw new Error(`Floor ${floorId} is not open`);
  const props: SimProp[] = [];
  for (const b of CORE_BLOCKS) {
    if (b.kind === "elevator" || b.kind === "service_elevator") {
      props.push({ id: b.kind === "elevator" ? `lift-${b.id.toLowerCase()}` : b.id === "service-elevator" ? "lift-service" : "lift-service-2", kind: b.kind === "elevator" ? "elevator" : "service_elevator", sprite: coreSprite(b), x: b.doorX, y: b.doorY, solid: true, interaction: "lift" as const });
    } else if (b.kind === "stairwell") {
      // slower than the elevators and it costs a quarter heart per flight
      props.push({ id: b.id === "stairwell-1" ? "stairs-north" : "stairs-south", kind: "stairwell", sprite: coreSprite(b), x: b.doorX, y: b.doorY, solid: true, interaction: "stairs" });
    } else if (b.staffOnly) {
      // storage and the power and water risers: a keycard door for the service crews
      props.push({ id: `door-${b.id}`, kind: "glass-door", sprite: "glass-door-left", x: b.doorX, y: b.doorY, solid: true, interaction: "door", open: false, auto: true, lock: { method: "keycard", key: "service" } });
    }
  }
  const fixtures = wallFixtures(floorId, UPPER_EDGES);
  props.push(...fixtures.props);
  props.push(...coreMachines(floorId));
  const restSeats: Array<{ x: number; y: number }> = [...fixtures.restSeats];
  // no potted trees standing in the halls (user, Dec 16): greenery lives in the planters and beside the machines
  props.push(...floorFurnishing(floorId));
  const npcs: TowerFloorNpc[] = [];
  const offices: OfficeRoom[] = [];
  const occupied = new Set<number>();
  // staff live small: each block (one suite) holds several homes; blocks take the roomier suites in order
  const byBlock = new Map<number, Household[]>();
  for (const h of householdsOn(floorId)) byBlock.set(h.block, [...(byBlock.get(h.block) ?? []), h]);
  const roomy = roomySuites(floorId).filter((i) => !unitInfo(floorId, i).business);
  const blockAt = new Map([...byBlock.keys()].map((b) => [roomy[b], b] as const).filter(([i]) => i !== undefined));
  const homes: HomeSuite[] = [];
  for (let i = 0; i < suitesFor(UPPER_EDGES); i++) {
    const u = unitInfo(floorId, i);
    const block = blockAt.has(i) ? byBlock.get(blockAt.get(i)!) ?? [] : [];
    if (block.length && !u.business) {
      // staff quarters: a keyed door, the block's name over it, and each home a small corner of the suite (bed and seat)
      const side = u.west ? "n" : "s";
      for (const dy of [-(doorHalf(u) + 1), doorHalf(u) + 1]) {
        const hz = u.face === "n" || u.face === "s";
        props.push({ id: `sign-${u.slotId}-${dy}`, kind: "shopsign", sprite: `shopsign-office-${side}`, x: hz ? u.doorX + dy : u.doorX, y: hz ? u.doorY : u.doorY + dy, solid: true });
      }
      const rect = { x0: u.x0, y0: u.y0, x1: u.x1, y1: u.y1 };
      props.push(...suiteDoors(u.slotId, u.doorX, u.doorY, true, u.face === "n" || u.face === "s", doorHalf(u), rect));
      props.push(nameSign(u, u.slotId, "office", blockName(block[0])));
      const [ix, iy] = inward(u);
      const depth = ix ? u.x1 - u.x0 : u.y1 - u.y0;
      const length = ix ? u.y1 - u.y0 : u.x1 - u.x0;
      const at = (d: number, sd = 0) => ({ x: u.doorX + ix * d + (iy ? sd : 0), y: u.doorY + iy * d + (ix ? sd : 0) });
      if (block[0].kind === "dorm") {
        // a dorm: bunks along the back wall and down the room, a bench by the door
        const h = block[0];
        props.push({ id: `home-seat-${u.slotId}`, kind: "seating", sprite: "bench-west", x: at(4).x, y: at(4).y, solid: true });
        const n = h.adults.length, step = Math.max(3, Math.floor((length - 4) / Math.max(1, Math.ceil(n / 2))));
        for (let k = 0; k < Math.ceil(n / 2); k += 1) for (const d of [depth - 3, depth - 7]) {
          const lat = -Math.floor(length / 2) + 3 + k * step;
          if (lat > Math.floor(length / 2) - 2) continue; // a smaller room fits fewer bunks
          const b = at(Math.max(6, d), lat);
          props.push({ id: `home-bunk-${u.slotId}-${k}-${d}`, kind: "bed", sprite: "bed-hostel", x: b.x, y: b.y, solid: true });
        }
        homes.push({ householdId: h.id, slotId: u.slotId, rect, spots: [ix ? at(4, 1) : at(3, 0), at(Math.min(depth - 2, 8), -3), at(Math.min(depth - 2, 8), 3)] });
        continue;
      }
      // the homes sit side by side along the suite, each with a bed at the back and a seat up front
      const share = length / block.length;
      block.forEach((h, k) => {
        const mid = Math.round(-length / 2 + share * (k + 0.5));
        const seat = at(4, mid), bed = at(Math.max(7, depth - 3), mid);
        props.push({ id: `home-seat-${h.id}`, kind: "seating", sprite: h.kind === "hotel" ? "chair-south" : "sofa-south", x: seat.x, y: seat.y, solid: true });
        props.push({ id: `home-bed-${h.id}`, kind: "bed", sprite: "bed-hostel", x: bed.x, y: bed.y, solid: true });
        homes.push({ householdId: h.id, slotId: u.slotId, rect, spots: [ix ? at(4, mid + 1) : at(3, mid), at(Math.max(6, depth - 6), mid - 1), at(6, mid + 1)] });
      });
      continue;
    }
    const type = u.business ? u.business.type : "vacant";
    const side = u.west ? "n" : "s";
    for (const dy of [-(doorHalf(u) + 1), doorHalf(u) + 1]) {
      const hz = u.face === "n" || u.face === "s";
      props.push({ id: `sign-${u.slotId}-${dy}`, kind: "shopsign", sprite: `shopsign-${type}-${side}`, x: hz ? u.doorX + dy : u.doorX, y: hz ? u.doorY : u.doorY + dy, solid: true, ...(u.business ? {} : { interaction: "forrent" as const }) });
    }
    props.push(...suiteDoors(u.slotId, u.doorX, u.doorY, !u.business, u.face === "n" || u.face === "s", doorHalf(u), { x0: u.x0, y0: u.y0, x1: u.x1, y1: u.y1 }));
    if (u.business) { props.push(nameSign(u, u.slotId, u.business.type, u.business.name)); props.push(...shopFitProps(u, u.business.id, u.business.name)); occupied.add(i); }
    if (u.business?.name === "Lumen Care Clinic") {
      // the recovery bed: where you wake after passing out (not solid, so you can step out of it)
    }
    if (u.business?.name === "Hostel") {
      // two free-trial beds at the back of the hostel
      for (const dy of [-7, 7]) {
        // on the public side of the hostel's STAFF ONLY wall
        props.push({ id: `bed-${u.slotId}-${dy}`, kind: "bed", sprite: "bed-hostel", x: u.doorX + inward(u)[0] * 5, y: u.doorY + dy, solid: true, interaction: "sleep" });
        // your briefcase waits beside the bed (pick it up and it goes in a POCKETS slot)
      }
    }
    if (u.business && (u.face === "n" || u.face === "s")) {
      // a small suite on an east-west wall: just the counter and the keeper behind it
      npcs.push({ id: `shop:${u.business.id}`, displayName: u.business.name, x: shopFit(u).keeper[0], y: shopFit(u).keeper[1], businessId: u.business.id, type: u.business.type, name: u.business.name });
    } else if (u.business && (u.y1 - u.y0 < OFFICE.width + 2 || u.x1 - u.x0 < 32)) {
      // a half-height suite: no room for a back office, just the counter and the keeper
      npcs.push({ id: `shop:${u.business.id}`, displayName: u.business.name, x: shopFit(u).keeper[0], y: shopFit(u).keeper[1], businessId: u.business.id, type: u.business.type, name: u.business.name });
    } else if (u.business) {
      // the manager's private office against the outer wall, with the shift lead's desk right outside its door
      const room = officeRoom(u);
      offices.push(room);
      const unitId = u.business.id;
      const dir = u.west ? 1 : -1;
      props.push({ id: officeDoorId(unitId), kind: "glass-door", sprite: "glass-door-left", x: room.doorX, y: room.doorY, solid: true, interaction: "door", open: false, auto: true, lock: { method: "fingerprint", key: officeOwnerId(unitId) } });
      const inner = u.west ? room.x0 + 4 : room.x1 - 4;
      props.push({ id: `desk-${unitId}`, kind: "desk", sprite: "reception-desk", x: inner, y: room.doorY, solid: true });
      props.push({ id: `chair-${unitId}`, kind: "seating", sprite: "chair-south", x: inner - dir * 2, y: room.doorY, solid: true });
      const out = room.doorX + dir * 5;
      props.push({ id: `leaddesk-${unitId}`, kind: "desk", sprite: "reception-desk", x: out, y: room.doorY, solid: true });
      props.push({ id: `leadchair-${unitId}`, kind: "seating", sprite: "chair-south", x: out + dir * 2, y: room.doorY, solid: true });
      npcs.push({
        id: `shop:${u.business.id}`,
        displayName: u.business.name,
        x: shopFit(u).keeper[0],
        y: shopFit(u).keeper[1],
        businessId: u.business.id,
        type: u.business.type,
        name: u.business.name,
      });
    }
  }
  for (const p of props) if (p.kind === "seating" && !/^(chair|leadchair)-/.test(p.id) && !restSeats.some((r) => r.x === p.x && r.y === p.y)) restSeats.push({ x: p.x, y: p.y });
  const label = floorLabel(floorId);
  const data: FloorData = {
    id: `floor-${floorId}`,
    label: `${floorId} · ${label.toUpperCase()}`,
    source: "Generated from the Shadow Tower roster (data/shadow-tower.ts): shared floor plate, 14 suites.",
    spawn: { x: Math.floor(W / 2), y: Y(205) },
    rows: makePlateRows(offices, false, occupied),
    rooms: [
      { id: "walkway", label: `${floorId} · WALKWAY`, rect: [WALK_X0 + 1, BACK.wall2 + 1, WALK_X1 - WALK_X0 - 1, SOUTH_HALL_Y1 - BACK.wall2 - 1] },
    ],
    props,
    restSeats,
  };
  return { data, npcs, homes };
}

export const TOWER_FLOOR_SIZE = { width: W, height: H } as const;

/** Lumen Care Clinic is unit 02-02 on the Mezzanine; you wake up in its bed, at the back of the clinic, when your hearts run out. */
export const CLINIC_FLOOR_ID = "01";
/** The recovery bed in Lumen Care Clinic (now in the lobby), at the back of the clinic: you wake here after passing out. */
const CLINIC_UNIT = unitGeom(LOBBY_SHOPS.find((l) => l.name === "Lumen Care Clinic")?.index ?? 2, LOBBY_EDGES);
// the first ward bed, behind its curtains (the ward door is never locked, so you can walk out)
const [CSX, CSY] = clinicBeds(CLINIC_UNIT)[0];
export const CLINIC_SPAWN = { x: CSX, y: CSY } as const;
