import type { FloorData, SimProp } from "../engine/types";
import { OFFICE, officeDoorId, officeOwnerId } from "./access";
import { SHADOW_TOWER } from "./shadow-tower";
import { BACK, CORE, CORE_BLOCKS, coreSprite } from "./core";
import { floorFurnishing } from "./furnishing";

/**
 * Floors 02-07 of Shadow Tower, generated from the tower roster in shadow-tower.ts
 * (the approved Floor 2-6 shops; Floor 7 is vacant). One shared floor plate:
 * a central building core (six lifts, stairs, restrooms, storage, risers; see core.ts),
 * an east-west hallway running through it, four suites on each side.
 * Shops are found by walking: the Tower has no directory.
 */
// A square building, 229 x 229 (shrunk 15%, 15% and 5%, Dec 16, so the clinic, hostel and shops are a short walk from the elevators), the elevator core dead center. Entrance on the south wall.
// West and east columns of long, shallow units whose long side faces the walkway; the back strip
// (stairwells, service elevators, restrooms) sits against the north wall behind a corridor.
// Walls between units are one tile thin.
const W = 229;
const H = 229;
// Shops sit close to the middle (user, Dec 16): an inner row of suites fronts the main walkway, a service walkway
// runs behind them, and an outer row of suites against the windows opens onto that service walkway.
const WALK_X0 = 85;   // west inner suites' glass front on the main walkway
const WALK_X1 = 143;  // east inner suites' glass front
/** The service walkways between the inner and outer rows: walls at OUTER_X (outer suites' fronts) and BACK_X (inner suites' backs). */
const OUTER_X0 = 36, BACK_X0 = 44, BACK_X1 = 184, OUTER_X1 = 192;
const LOBBY_EDGES = [41, 61, 81, 101, 121, 141, 163, 228] as const;  // six suites and a large corner unit a side in each row; a cross hall (y 36-40) links the service walkways to the main one
// every floor follows the lobby plan (user, Dec 16): six suites and a large corner suite a side (14 a floor); most businesses do not need much space; only the lobby has reception
const UPPER_EDGES = LOBBY_EDGES;
export const HIGH_EDGES = LOBBY_EDGES;
/** Suites a floor holds with a given set of edges: one column each side. */
export const suitesFor = (edges: readonly number[]) => 2 * (edges.length - 1) + 2 * (edges.length - 2);
/** The corner showrooms now line up with the walkway wall. */
const SHOW_X0 = WALK_X0;
const SHOW_X1 = WALK_X1;
/** Shop doorways are wide: five tiles of sliding glass, not an office door. */
export const DOOR_HALF = 2;
const COUNTER_DEPTH = 10;
const KEEPER_DEPTH = 13;
const COUNTER_HALF = 8;

export const PLATE = {
  width: W, height: H, walkX0: WALK_X0, walkX1: WALK_X1, showX0: SHOW_X0, showX1: SHOW_X1,
  outerX0: OUTER_X0, backX0: BACK_X0, backX1: BACK_X1, outerX1: OUTER_X1,
  backWall: BACK.wall1, frontWall: BACK.wall2, upperEdges: UPPER_EDGES, lobbyEdges: LOBBY_EDGES,
} as const;

export const OPEN_TOWER_FLOOR_IDS = ["02", "03", "04", "05", "06", "07"] as const;
export const isOpenTowerFloor = (id: string) => (OPEN_TOWER_FLOOR_IDS as readonly string[]).includes(id);

/**
 * The lobby's units (index 0-4 west column north to south, 5-9 east). Occupied spaces sit toward the front, vacant ones toward the back;
 * the two corner units by the street are showrooms. These shops moved down from the upper floors, whose old suites now stand vacant.
 */
export const LOBBY_SHOPS: ReadonlyArray<{ index: number; id: string; name: string; type: "shop" | "service" | "office" }> = [
  // as on the approved plan: west SHADOW SPACE, for rent, BANK, for rent, ELECTRONICS showroom; east RESTAURANT, three for rent, FURNITURE showroom
  // seven units a side now (indexes 0-6 west, 7-13 east); occupied ones toward the street, vacant ones toward the back
  { index: 4, id: "01-pablo-corp-real-estate", name: "Shadow Space", type: "office" },
  { index: 5, id: "01-banco-ombra", name: "Banco Ombra", type: "service" },
  { index: 6, id: "01-electronics", name: "Electronics", type: "shop" },
  { index: 12, id: "01-common-table-67", name: "Common Table 67", type: "shop" },
  { index: 13, id: "01-furniture", name: "Furniture", type: "shop" },
];
/** Businesses that now live in the lobby; their old suites upstairs are drawn vacant. */
export const MOVED_TO_LOBBY: ReadonlySet<string> = new Set(["02-common-table-67", "02-banco-ombra", "02-pablo-corp-real-estate", "02-furniture", "03-office-equipment"]);

/** The sliding glass panels across a suite's doorway: they part when someone walks up and close behind them. */
/** Vacant suites are locked: a keycard (`card:suite:<id>`) comes with a lease, a purchase, or a SHADOW SPACE tour. */
export const suiteKey = (id: string) => `suite:${id}`;
export function suiteDoors(id: string, x: number, doorY: number, locked = false): SimProp[] {
  return Array.from({ length: DOOR_HALF * 2 + 1 }, (_, k): SimProp => ({ id: `slide-${id}-${k}`, kind: "glass-door", sprite: "slidedoor-v", x, y: doorY - DOOR_HALF + k, solid: true, interaction: "door", open: false, auto: true, ...(locked ? { lock: { method: "keycard" as const, key: suiteKey(id) } } : {}) }));
}

export type UnitGeom = { index: number; west: boolean; outer: boolean; x0: number; x1: number; y0: number; y1: number; doorX: number; doorY: number };
/**
 * A unit's interior and its door. Index 0..per-1 are the west inner suites north to south (the last is the big
 * corner suite), per..2per-1 the east inner suites, then the outer suites behind the service walkways: west, then east.
 */
export function unitGeom(index: number, edges: readonly number[] = UPPER_EDGES): UnitGeom {
  const per = edges.length - 1;
  if (index < 2 * per) {
    const west = index < per;
    const row = index % per;
    const corner = row === per - 1;
    const y0 = edges[row] + 1, y1 = edges[row + 1] - 1;
    return { index, west, outer: false, x0: west ? (corner ? 1 : BACK_X0 + 1) : WALK_X1 + 1, x1: west ? WALK_X0 - 1 : corner ? W - 2 : BACK_X1 - 1, y0, y1, doorX: west ? WALK_X0 : WALK_X1, doorY: Math.floor((y0 + y1) / 2) };
  }
  const k = index - 2 * per, perOuter = per - 1;
  const west = k < perOuter;
  const row = k % perOuter;
  const y0 = edges[row] + 1, y1 = edges[row + 1] - 1;
  return { index, west, outer: true, x0: west ? 1 : OUTER_X1 + 1, x1: west ? OUTER_X0 - 1 : W - 2, y0, y1, doorX: west ? OUTER_X0 : OUTER_X1, doorY: Math.floor((y0 + y1) / 2) };
}

/** A private office room against a unit's outer wall: walls on the plate, a gap where its door goes. */
export type OfficeRoom = { x0: number; y0: number; x1: number; y1: number; doorX: number; doorY: number };
export function officeRoom(u: UnitGeom): OfficeRoom {
  const y0 = u.doorY - OFFICE.width / 2, y1 = u.doorY + OFFICE.width / 2;
  return u.west
    ? { x0: u.x0 + 1, y0, x1: u.x0 + 1 + OFFICE.depth, y1, doorX: u.x0 + 1 + OFFICE.depth, doorY: u.doorY }
    : { x0: u.x1 - 1 - OFFICE.depth, y0, x1: u.x1 - 1, y1, doorX: u.x1 - 1 - OFFICE.depth, doorY: u.doorY };
}

export function makePlateRows(offices: readonly OfficeRoom[] = [], lobby = false): string[] {
  const edges = lobby ? LOBBY_EDGES : UPPER_EDGES;
  const rows = Array.from({ length: H }, () => Array.from({ length: W }, () => "."));
  const set = (x: number, y: number, c: string) => { rows[y][x] = c; };
  for (let x = 0; x < W; x++) { set(x, 0, "#"); set(x, H - 1, "#"); }
  for (let y = 0; y < H; y++) { set(0, y, "#"); set(W - 1, y, "#"); }
  // the corridor's front wall, with one opening to the lobby beside the restrooms
  for (let x = 0; x < W; x++) set(x, BACK.wall2, "#");
  for (let x = BACK.openX0; x <= BACK.openX1; x++) set(x, BACK.wall2, ".");
  // the inner suites' glass fronts on the main walkway, the service walkways behind them, and the thin walls
  // between suites; the cross hall along the north (above the first edge) links every walkway
  const last = edges[edges.length - 2];
  for (const wx of [WALK_X0, WALK_X1]) for (let y = edges[0]; y < H; y++) set(wx, y, "#");
  for (const cx of [OUTER_X0, BACK_X0, BACK_X1, OUTER_X1]) for (let y = edges[0]; y <= last; y++) set(cx, y, "#");
  for (const e of edges) {
    const service = e !== last;
    for (let x = 0; x <= WALK_X0; x++) if (!service || x <= OUTER_X0 || x >= BACK_X0) set(x, e, "#");
    for (let x = WALK_X1; x < W; x++) if (!service || x <= BACK_X1 || x >= OUTER_X1) set(x, e, "#");
  }
  for (let i = 0; i < suitesFor(edges); i++) { const u = unitGeom(i, edges); for (let dy = -DOOR_HALF; dy <= DOOR_HALF; dy++) set(u.doorX, u.doorY + dy, "+"); }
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
    if (b.kind === "restroom") set(b.doorX, b.doorY, "+");
  }
  {
    // shop counters just inside each door, with the keeper behind them (the lobby counters only where a shop stands)
    for (let i = 0; i < suitesFor(edges); i++) {
      if (lobby && !LOBBY_SHOPS.some((l) => l.index === i)) continue;
      const u = unitGeom(i, edges);
      const cx = u.west ? u.doorX - COUNTER_DEPTH : u.doorX + COUNTER_DEPTH;
      for (let y = u.doorY - COUNTER_HALF; y <= u.doorY + COUNTER_HALF; y++) set(cx, y, "R");
    }
  }
  return rows.map((row) => row.join(""));
}

export type TowerFloorNpc = { id: string; displayName: string; x: number; y: number; businessId: string; type: string; name: string };

function unitInfo(floorId: string, index: number) {
  const g = unitGeom(index);
  const slotId = `${floorId}-${String(index + 1).padStart(2, "0")}`;
  const slot = SHADOW_TOWER.slots.find((s) => s.id === slotId);
  const found = slot?.businessId ? SHADOW_TOWER.businesses.find((b) => b.id === slot.businessId) : undefined;
  const business = found && !MOVED_TO_LOBBY.has(found.id) ? found : undefined;
  return { ...g, slotId, business };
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
  for (const e of edges.slice(1, edges === LOBBY_EDGES ? -2 : -1).filter((_, k) => k % 2 === 0)) {
    for (const west of [true, false]) {
      const x = west ? WALK_X0 + 1 : WALK_X1 - 1;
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

export function buildTowerFloor(floorId: string): { data: FloorData; npcs: TowerFloorNpc[] } {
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
  for (const [px, py] of [[WALK_X0 + 1, LOBBY_EDGES[0] + 2], [WALK_X1 - 1, LOBBY_EDGES[0] + 2], [WALK_X0 + 1, H - 4], [WALK_X1 - 1, H - 4]]) props.push({ id: `hall-plant-${px}-${py}`, kind: "plant", sprite: "plant-west", x: px, y: py, solid: true });
  props.push(...floorFurnishing(floorId));
  const npcs: TowerFloorNpc[] = [];
  const offices: OfficeRoom[] = [];
  for (let i = 0; i < suitesFor(UPPER_EDGES); i++) {
    const u = unitInfo(floorId, i);
    const type = u.business ? u.business.type : "vacant";
    const side = u.west ? "n" : "s";
    for (const dy of [-(DOOR_HALF + 1), DOOR_HALF + 1]) {
      props.push({ id: `sign-${u.slotId}-${dy}`, kind: "shopsign", sprite: `shopsign-${type}-${side}`, x: u.doorX, y: u.doorY + dy, solid: true, ...(u.business ? {} : { interaction: "forrent" as const }) });
    }
    props.push(...suiteDoors(u.slotId, u.doorX, u.doorY, !u.business));
    if (u.business?.name === "Lumen Care Clinic") {
      // the recovery bed: where you wake after passing out (not solid, so you can step out of it)
      props.push({ id: `bed-${u.slotId}-clinic`, kind: "bed", sprite: "bed-hostel", x: CLINIC_SPAWN.x, y: CLINIC_SPAWN.y, solid: false });
    }
    if (u.business?.name === "Hostel") {
      // two free-trial beds at the back of the hostel
      for (const dy of [-7, 7]) {
        props.push({ id: `bed-${u.slotId}-${dy}`, kind: "bed", sprite: "bed-hostel", x: u.west ? u.x0 + 3 : u.x1 - 3, y: u.doorY + dy, solid: true, interaction: "sleep" });
        // your briefcase waits beside the bed (pick it up and it goes in a POCKETS slot)
        if (dy < 0) props.push({ id: `briefcase-${u.slotId}`, kind: "item", sprite: "briefcase-floor", x: u.west ? u.x0 + 6 : u.x1 - 6, y: u.doorY + dy, solid: true, interaction: "pickup" });
      }
    }
    if (u.business) {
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
        x: u.west ? u.doorX - KEEPER_DEPTH : u.doorX + KEEPER_DEPTH,
        y: u.doorY,
        businessId: u.business.id,
        type: u.business.type,
        name: u.business.name,
      });
    }
  }
  for (const p of props) if (p.kind === "seating" && !/^(chair|leadchair)-/.test(p.id) && !restSeats.some((r) => r.x === p.x && r.y === p.y)) restSeats.push({ x: p.x, y: p.y });
  const label = SHADOW_TOWER.floors.find((f) => f.id === floorId)?.label ?? `Floor ${Number(floorId)}`;
  const data: FloorData = {
    id: `floor-${floorId}`,
    label: `${floorId} · ${label.toUpperCase()}`,
    source: "Generated from the Shadow Tower roster (data/shadow-tower.ts): shared floor plate, 14 suites.",
    spawn: { x: Math.floor(W / 2), y: H - 6 },
    rows: makePlateRows(offices),
    rooms: [
      { id: "walkway", label: `${floorId} · WALKWAY`, rect: [WALK_X0 + 1, BACK.wall2 + 1, WALK_X1 - WALK_X0 - 1, H - BACK.wall2 - 2] },
    ],
    props,
    restSeats,
  };
  return { data, npcs };
}

export const TOWER_FLOOR_SIZE = { width: W, height: H } as const;

/** Lumen Care Clinic is unit 02-02 on the Mezzanine; you wake up in its bed, at the back of the clinic, when your hearts run out. */
export const CLINIC_FLOOR_ID = "02";
/** The recovery bed in Lumen Care Clinic, wherever the clinic's suite is: you wake here after passing out. */
const CLINIC_INDEX = Number(SHADOW_TOWER.businesses.find((b) => b.id === "02-lumen-care-clinic")?.slotId.slice(3) ?? "3") - 1;
export const CLINIC_SPAWN = { x: unitGeom(CLINIC_INDEX).west ? unitGeom(CLINIC_INDEX).x0 + 3 : unitGeom(CLINIC_INDEX).x1 - 3, y: unitGeom(CLINIC_INDEX).doorY } as const;
