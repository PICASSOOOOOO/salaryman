/**
 * B1, THE DOCK (user, Dec 17: "handle the basements and shipments, that's how the building gets supplies first").
 * The first basement open to play, by the service elevator. Same plate and back strip as every floor (stairs, service
 * elevators, restrooms stacked in the same place). The interior half is the basement departments in two rows of
 * rooms off the DOCK HALL; a passage runs south from the hall to the outside loading and staging yard. Trucks back
 * into four bays along the yard's south wall, and permitted outsiders come in through the DOCK GATE (the city is on
 * lockdown, so the street doors upstairs stay shut: the dock is the only way in, by permit).
 */
import { hasDoorTile } from "./service-rooms";
import type { FloorData, SimProp } from "../engine/types";
import { BACK, CORE_BLOCKS, coreSprite } from "./core";
import { SIZE } from "./plate-cuts";

export const DOCK_FLOOR = "B1";
const W = SIZE, H = SIZE;

/** The DOCK HALL runs west to east under the back strip; the rooms sit south of it; the yard is the south half. */
export const DOCK = {
  hallY0: BACK.wall2 + 1, hallY1: BACK.wall2 + 7,
  roomTop: BACK.wall2 + 8, roomBottom: 79,
  passX0: BACK.openX0, passX1: BACK.openX1,
  yardY0: 80, yardY1: H - 2,
} as const;

/** The basement departments, west to east (from shadow-tower.ts B1; Power and Water share a room). */
export const DOCK_ROOMS: ReadonlyArray<{ id: string; name: string; x0: number; x1: number }> = (() => {
  const names = ["Administration", "Shipping", "City Warehouse", "Food Supply", "Trash", "Construction", "Materials Supply", "Power & Water"];
  const west = [0, 26, 51, 77, DOCK.passX0 - 1];
  const east = [DOCK.passX1 + 1, 141, 166, 192, W - 1];
  const out: Array<{ id: string; name: string; x0: number; x1: number }> = [];
  for (let k = 0; k < 4; k++) out.push({ id: `b1-${k}`, name: names[k], x0: west[k], x1: west[k + 1] });
  for (let k = 0; k < 4; k++) out.push({ id: `b1-${k + 4}`, name: names[k + 4], x0: east[k], x1: east[k + 1] });
  return out;
})();

/** The four loading bays: where a truck stands, nose to the north, backed up to the south wall. */
export const BAYS: ReadonlyArray<{ id: number; x: number; y: number }> = [32, 66, 152, 186].map((x, id) => ({ id, x, y: H - 8 }));
/** The gate in the south wall and the permit booth just inside it. */
export const DOCK_GATE = { x0: 101, x1: 116, y: H - 1 } as const;
export const PERMIT_BOOTH = { x: 108, y: H - 10 } as const;
/** Where outsiders appear (just inside the gate) and the dock board (by the passage, where you come in). */
export const GATE_IN = { x: 108, y: H - 4 } as const;
export const DOCK_BOARD = { x: DOCK.passX0 - 2, y: DOCK.yardY0 + 2 } as const;
/** Where you step out of the service elevator (the back corridor, as on every floor). */
export const SERVICE_EXIT = { x: 81, y: 14 } as const;

function rows(): string[] {
  const g = Array.from({ length: H }, () => Array.from({ length: W }, () => "."));
  const set = (x: number, y: number, c: string) => { if (y >= 0 && y < H && x >= 0 && x < W) g[y][x] = c; };
  for (let x = 0; x < W; x++) { set(x, 0, "#"); set(x, H - 1, "#"); }
  for (let y = 0; y < H; y++) { set(0, y, "#"); set(W - 1, y, "#"); }
  // the back strip, the same as every floor
  for (let x = 0; x < W; x++) set(x, BACK.wall2, "#");
  for (let x = BACK.openX0; x <= BACK.openX1; x++) set(x, BACK.wall2, ".");
  for (const x of [BACK.x0, BACK.x1]) for (let y = 0; y <= BACK.wall2; y++) set(x, y, "#");
  for (const b of CORE_BLOCKS) {
    if (b.kind === "elevator") continue; // the passenger cars stop at the lobby
    for (let x = b.x0; x <= b.x1; x++) { set(x, b.y0, "#"); set(x, b.y1, "#"); }
    for (let y = b.y0; y <= b.y1; y++) { set(b.x0, y, "#"); set(b.x1, y, "#"); }
    if (hasDoorTile(b)) set(b.doorX, b.doorY, "+");
  }
  // the rooms: a wall along the hall and one along the yard, a door onto each, thin walls between
  for (let x = 0; x < W; x++) if (x < DOCK.passX0 || x > DOCK.passX1) { set(x, DOCK.roomTop, "#"); set(x, DOCK.roomBottom, "#"); }
  for (const r of DOCK_ROOMS) {
    for (let y = DOCK.roomTop; y <= DOCK.roomBottom; y++) { set(r.x0, y, "#"); set(r.x1, y, "#"); }
    const mid = Math.floor((r.x0 + r.x1) / 2);
    for (let d = -2; d <= 2; d++) { set(mid + d, DOCK.roomTop, "+"); set(mid + d, DOCK.roomBottom, "+"); }
  }
  return g.map((r) => r.join(""));
}

const prop = (id: string, sprite: string, x: number, y: number, solid = true, extra: Partial<SimProp> = {}): SimProp => ({ id, kind: extra.kind ?? "furniture", sprite, x, y, solid, ...extra });

function props(): SimProp[] {
  const out: SimProp[] = [];
  for (const b of CORE_BLOCKS) {
    if (b.kind === "service_elevator") out.push({ id: b.id === "service-elevator" ? "lift-service" : "lift-service-2", kind: "service_elevator", sprite: coreSprite(b), x: b.doorX, y: b.doorY, solid: true, interaction: "lift" });
    else if (b.kind === "stairwell") out.push({ id: b.id === "stairwell-1" ? "stairs-north" : "stairs-south", kind: "stairwell", sprite: coreSprite(b), x: b.doorX, y: b.doorY, solid: true, interaction: "stairs" });
    else if (b.staffOnly) out.push({ id: `door-${b.id}`, kind: "glass-door", sprite: "glass-door-left", x: b.doorX, y: b.doorY, solid: true, interaction: "door", open: false, auto: true, lock: { method: "keycard", key: "service" } });
  }
  // each department: its name lit over the hall door, and what it works with inside
  for (const r of DOCK_ROOMS) {
    const mid = Math.floor((r.x0 + r.x1) / 2), cy = Math.floor((DOCK.roomTop + DOCK.roomBottom) / 2);
    out.push(prop(`namesign-${r.id}`, `namesign-n-service-${r.name}`, mid, DOCK.roomTop, false, { kind: "sign" }));
    out.push(prop(`desk-${r.id}`, "reception-desk", mid, DOCK.roomTop + 6));
    out.push(prop(`chair-${r.id}`, "chair-south", mid, DOCK.roomTop + 8));
    const stacked = /Warehouse|Shipping|Food|Materials/.test(r.name);
    for (let k = 0; k < (stacked ? 10 : 4); k++) {
      const x = r.x0 + 4 + ((k * 7) % Math.max(4, r.x1 - r.x0 - 7)), y = cy + 4 + Math.floor((k * 7) / Math.max(4, r.x1 - r.x0 - 7)) * 6;
      if (y < DOCK.roomBottom - 3) out.push(prop(`crate-${r.id}-${k}`, k % 3 === 2 ? "pallet" : "crate", x, y));
    }
    if (r.name === "Trash") for (const dx of [-6, 6]) out.push(prop(`bin-${r.id}-${dx}`, "bin", mid + dx, cy, true));
  }
  // the yard: the gate, the permit booth, the dock board, staging stacks and yard lights
  for (let x = DOCK_GATE.x0; x <= DOCK_GATE.x1; x += 3) out.push(prop(`gate-${x}`, "dock-gate", x, DOCK_GATE.y, true));
  out.push(prop("permit-booth", "reception-desk", PERMIT_BOOTH.x, PERMIT_BOOTH.y));
  out.push(prop("dock-board", "jobboard", DOCK_BOARD.x, DOCK_BOARD.y, true, { interaction: "dockboard" }));
  for (const [sx, sy] of [[20, 110], [50, 130], [168, 110], [196, 130], [24, 160], [192, 160]]) {
    for (let k = 0; k < 6; k++) out.push(prop(`stage-${sx}-${k}`, k % 2 ? "pallet" : "crate", sx + (k % 3) * 3, sy + Math.floor(k / 3) * 3, true, k % 2 ? {} : { interaction: "haul" }));
  }
  for (const x of [20, 60, 108, 156, 196]) for (const y of [96, 150, 196]) out.push(prop(`yardlight-${x}-${y}`, "lamp-lit", x, y, true));
  for (const b of BAYS) out.push(prop(`baymark-${b.id}`, "bay-mark", b.x, b.y + 4, false));
  return out;
}

export function buildDockFloor(): { data: FloorData } {
  const data: FloorData = {
    id: "floor-B1",
    label: "B1 · THE DOCK",
    source: "data/dock.ts: the basement departments and the outside loading and staging yard.",
    spawn: { ...SERVICE_EXIT },
    rows: rows(),
    rooms: [
      { id: "dock-hall", label: "B1 · DOCK HALL", rect: [1, DOCK.hallY0, W - 2, DOCK.hallY1 - DOCK.hallY0 + 1] },
      { id: "dock-yard", label: "B1 · LOADING YARD", rect: [1, DOCK.yardY0, W - 2, DOCK.yardY1 - DOCK.yardY0 + 1] },
    ],
    props: props(),
    restSeats: [],
  };
  return { data };
}
