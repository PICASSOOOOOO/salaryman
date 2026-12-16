import type { FloorData, SimProp } from "../engine/types";
import { OFFICE, officeDoorId, officeOwnerId } from "./access";
import { SHADOW_TOWER } from "./shadow-tower";
import { CORE_BLOCKS, coreSprite } from "./core";
import { floorFurnishing } from "./furnishing";

/**
 * Floors 02-07 of Shadow Tower, generated from the tower roster in shadow-tower.ts
 * (the approved Floor 2-6 shops; Floor 7 is vacant). One shared floor plate:
 * a central building core (six lifts, stairs, restrooms, storage, risers; see core.ts),
 * an east-west hallway running through it, four suites on each side.
 * Shops are found by walking: the Tower has no directory.
 */
// One shared plate for every floor, about ten times the area of the first plate (148x88):
// suites 114 wide and 111 deep, a 44-tile hallway. Each suite is an empty shell with room
// for several rooms and offices, to be built out with walls, doors, furniture and equipment.
// A square building, 10% less floor than the first long plate: 334 x 334, the elevator core dead center.
const W = 334;
const H = 334;
const NORTH_WALL = 145;
const SOUTH_WALL = 190;
const HALL_TOP = 146;
const HALL_BOTTOM = 189;
const SUITE_WALLS_X = [3, 86, 169, 252, 333];
const DOOR_X = [44, 127, 210, 293];
const COUNTER_DEPTH = 25;
const KEEPER_DEPTH = 32;
const COUNTER_HALF = 19;

export const PLATE = { width: W, height: H, northWall: NORTH_WALL, southWall: SOUTH_WALL, hallTop: HALL_TOP, hallBottom: HALL_BOTTOM, doorX: DOOR_X, suiteWallsX: SUITE_WALLS_X } as const;

export const OPEN_TOWER_FLOOR_IDS = ["02", "03", "04", "05", "06", "07"] as const;
export const isOpenTowerFloor = (id: string) => (OPEN_TOWER_FLOOR_IDS as readonly string[]).includes(id);

/** A private office room in a suite's back corner: walls on the plate, a gap where its door goes. */
export type OfficeRoom = { x0: number; y0: number; x1: number; y1: number; doorX: number; doorY: number };
export function officeRoom(doorX: number, north: boolean): OfficeRoom {
  const x0 = doorX + OFFICE.dx, x1 = x0 + OFFICE.width;
  return north
    ? { x0, y0: 3, x1, y1: 3 + OFFICE.depth, doorX: x0 + Math.floor(OFFICE.width / 2), doorY: 3 + OFFICE.depth }
    : { x0, y0: H - 4 - OFFICE.depth, x1, y1: H - 4, doorX: x0 + Math.floor(OFFICE.width / 2), doorY: H - 4 - OFFICE.depth };
}

export function makePlateRows(offices: readonly OfficeRoom[] = []): string[] {
  const rows = Array.from({ length: H }, () => Array.from({ length: W }, () => "."));
  const set = (x: number, y: number, c: string) => { rows[y][x] = c; };
  for (let x = 0; x < W; x++) { set(x, 0, "#"); set(x, H - 1, "#"); }
  for (let y = 0; y < H; y++) { set(0, y, "#"); set(W - 1, y, "#"); }
  for (const wallY of [NORTH_WALL, SOUTH_WALL]) {
    for (let x = 0; x < W; x++) set(x, wallY, "#");
    for (const dx of DOOR_X) set(dx, wallY, "+");
  }
  for (const wx of SUITE_WALLS_X) {
    for (let y = 1; y < NORTH_WALL; y++) set(wx, y, "#");
    for (let y = SOUTH_WALL + 1; y < H - 1; y++) set(wx, y, "#");
  }
  for (const o of offices) {
    for (let x = o.x0; x <= o.x1; x++) { set(x, o.y0, "#"); set(x, o.y1, "#"); }
    for (let y = o.y0; y <= o.y1; y++) { set(o.x0, y, "#"); set(o.x1, y, "#"); }
    set(o.doorX, o.doorY, ".");
  }
  // the building core: real blocks on the plate, walls shared, a door tile on the lift-lobby side
  for (const b of CORE_BLOCKS) {
    for (let x = b.x0; x <= b.x1; x++) { set(x, b.y0, "#"); set(x, b.y1, "#"); }
    for (let y = b.y0; y <= b.y1; y++) { set(b.x0, y, "#"); set(b.x1, y, "#"); }
    // restrooms are open to everyone; every other block is entered through a prop (lift, stairs, keycard door)
    if (b.kind === "restroom") set(b.doorX, b.doorY, "+");
  }
  // shop counters just inside each door, with the keeper behind them
  for (const dx of DOOR_X) {
    for (let x = dx - COUNTER_HALF; x <= dx + COUNTER_HALF; x++) { set(x, NORTH_WALL - COUNTER_DEPTH, "R"); set(x, SOUTH_WALL + COUNTER_DEPTH, "R"); }
  }
  return rows.map((row) => row.join(""));
}

export type TowerFloorNpc = { id: string; displayName: string; x: number; y: number; businessId: string; type: string; name: string };

function unitInfo(floorId: string, index: number) {
  const north = index < 4;
  const col = index % 4;
  const slotId = `${floorId}-${String(index + 1).padStart(2, "0")}`;
  const slot = SHADOW_TOWER.slots.find((s) => s.id === slotId);
  const business = slot?.businessId ? SHADOW_TOWER.businesses.find((b) => b.id === slot.businessId) : undefined;
  return { north, doorX: DOOR_X[col], slotId, business };
}

export function buildTowerFloor(floorId: string): { data: FloorData; npcs: TowerFloorNpc[] } {
  if (!isOpenTowerFloor(floorId)) throw new Error(`Floor ${floorId} is not open`);
  const props: SimProp[] = [];
  for (const b of CORE_BLOCKS) {
    if (b.kind === "elevator" || b.kind === "service_elevator") {
      props.push({ id: b.kind === "elevator" ? `lift-${b.id.toLowerCase()}` : "lift-service", kind: b.kind === "elevator" ? "elevator" : "service_elevator", sprite: coreSprite(b), x: b.doorX, y: b.doorY, solid: true, interaction: "lift" as const });
    } else if (b.kind === "stairwell") {
      // slower than the lifts and it costs a quarter heart per flight
      props.push({ id: b.id === "stairwell-1" ? "stairs-north" : "stairs-south", kind: "stairwell", sprite: coreSprite(b), x: b.doorX, y: b.doorY, solid: true, interaction: "stairs" });
    } else if (b.staffOnly) {
      // storage and the power and water risers: a keycard door for the service crews
      props.push({ id: `door-${b.id}`, kind: "glass-door", sprite: "glass-door-left", x: b.doorX, y: b.doorY, solid: true, interaction: "door", open: false, auto: true, lock: { method: "keycard", key: "service" } });
    }
  }
  // hallway furniture so the big floors are lived in: a cash machine and vending machine by the core,
  // benches to rest on between the suites, plants along the south wall
  props.push({ id: "hall-atm", kind: "atm", sprite: "atm-lobby", x: 134, y: HALL_TOP, solid: true, interaction: "atm" });
  props.push({ id: "hall-vending", kind: "vending", sprite: "vending-lobby", x: 136, y: HALL_TOP, solid: true, interaction: "vending" });
  const restSeats: Array<{ x: number; y: number }> = [];
  for (const bx of [86, 120, 205, 250]) {
    props.push({ id: `hall-bench-${bx}`, kind: "seating", sprite: "bench-west", x: bx, y: HALL_TOP + 1, solid: true });
    restSeats.push({ x: bx, y: HALL_TOP + 1 });
  }
  for (const px of [4, 86, 128, 206, 250, 330]) {
    props.push({ id: `hall-plant-${px}`, kind: "plant", sprite: "plant-west", x: px, y: HALL_BOTTOM, solid: true });
  }
  props.push(...floorFurnishing(floorId));
  const npcs: TowerFloorNpc[] = [];
  const offices: OfficeRoom[] = [];
  for (let i = 0; i < 8; i++) {
    const u = unitInfo(floorId, i);
    const wallY = u.north ? NORTH_WALL : SOUTH_WALL;
    const type = u.business ? u.business.type : "vacant";
    const side = u.north ? "n" : "s";
    for (const dx of [-1, 1]) {
      props.push({ id: `sign-${u.slotId}-${dx}`, kind: "shopsign", sprite: `shopsign-${type}-${side}`, x: u.doorX + dx, y: wallY, solid: true });
    }
    if (u.business?.name === "Hostel") {
      // two free-trial beds at the back of the hostel
      for (const dx of [-27, 27]) {
        props.push({ id: `bed-${u.slotId}-${dx}`, kind: "bed", sprite: "bed-hostel", x: u.doorX + dx, y: u.north ? 4 : H - 5, solid: true, interaction: "sleep" });
      }
    }
    if (u.business) {
      // the manager's private office at the back of the shop, with the shift lead's desk right outside its door
      const room = officeRoom(u.doorX, u.north);
      offices.push(room);
      const unitId = u.business.id;
      props.push({ id: officeDoorId(unitId), kind: "glass-door", sprite: "glass-door-left", x: room.doorX, y: room.doorY, solid: true, interaction: "door", open: false, auto: true, lock: { method: "fingerprint", key: officeOwnerId(unitId) } });
      const inner = u.north ? room.y0 + 4 : room.y1 - 4;
      props.push({ id: `desk-${unitId}`, kind: "desk", sprite: "reception-desk", x: room.doorX, y: inner, solid: true });
      props.push({ id: `chair-${unitId}`, kind: "seating", sprite: "chair-south", x: room.doorX, y: u.north ? inner - 2 : inner + 2, solid: true });
      const out = u.north ? room.doorY + 5 : room.doorY - 5;
      props.push({ id: `leaddesk-${unitId}`, kind: "desk", sprite: "reception-desk", x: room.doorX, y: out, solid: true });
      props.push({ id: `leadchair-${unitId}`, kind: "seating", sprite: "chair-south", x: room.doorX, y: u.north ? out + 2 : out - 2, solid: true });
      npcs.push({
        id: `shop:${u.business.id}`,
        displayName: u.business.name,
        x: u.doorX,
        y: u.north ? NORTH_WALL - KEEPER_DEPTH : SOUTH_WALL + KEEPER_DEPTH,
        businessId: u.business.id,
        type: u.business.type,
        name: u.business.name,
      });
    }
  }
  const label = SHADOW_TOWER.floors.find((f) => f.id === floorId)?.label ?? `Floor ${Number(floorId)}`;
  const data: FloorData = {
    id: `floor-${floorId}`,
    label: `${floorId} · ${label.toUpperCase()}`,
    source: "Generated from the Shadow Tower roster (data/shadow-tower.ts): shared floor plate, 8 suites.",
    spawn: { x: 4, y: HALL_TOP + 6 },
    rows: makePlateRows(offices),
    rooms: [
      { id: "hallway", label: `${floorId} · HALLWAY`, rect: [1, HALL_TOP, W - 2, HALL_BOTTOM - HALL_TOP + 1] },
    ],
    props,
    restSeats,
  };
  return { data, npcs };
}

export const TOWER_FLOOR_SIZE = { width: W, height: H } as const;

/** Lumen Care Clinic is unit 02-02 on the Mezzanine; you wake up in the hallway at its door when your hearts run out. */
export const CLINIC_FLOOR_ID = "02";
export const CLINIC_SPAWN = { x: DOOR_X[1], y: HALL_TOP + 1 } as const;
