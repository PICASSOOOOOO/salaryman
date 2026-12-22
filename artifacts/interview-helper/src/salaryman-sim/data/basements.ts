/**
 * B2 to B6, the lower basements (user, Dec 19: "finish the basement floors based on Replit notes"; the notes are
 * .agents/memory/tower-basement-layout.md). No public shops down here: department offices and operations only.
 * - B2: jail, corporate security and Collections (the dominant department, where the story's main crime happens);
 *   cells, Collections offices, a small security office and armory, investigations, fictional emergency comms.
 *   Security and investigators are corporate staff, not police.
 * - B3: disaster response: fires, floods, outages, biohazards and corpses; incinerator, fire station, maintenance crew.
 * - B4: vital supplies storage.
 * - B5: the power station and backup generators (the source of construction power exports).
 * - B6: water pumping and the plumbing department.
 * Same plate and back strip as every floor (stairs and service elevators stacked in place). Under the back strip a
 * hall runs west to east; a passage leads south to a cross corridor; rooms sit in two bands, four west and four east
 * of the passage in each band, sixteen rooms a floor. Each room is fitted for what it does. Room names are working
 * names, renamable.
 */
import { hasDoorTile } from "./service-rooms";
import type { FloorData, SimProp } from "../engine/types";
import { BACK, CORE_BLOCKS, coreSprite } from "./core";
import { SIZE } from "./plate-cuts";

const W = SIZE, H = SIZE;
export const LOWER_BASEMENTS = ["B2", "B3", "B4", "B5", "B6"] as const;
export type LowerBasement = (typeof LOWER_BASEMENTS)[number];
export const isLowerBasement = (id: string): id is LowerBasement => (LOWER_BASEMENTS as readonly string[]).includes(id);

export const BASE = {
  hallY0: BACK.wall2 + 1, hallY1: BACK.wall2 + 7,
  topY0: BACK.wall2 + 8, topY1: 104,
  corY0: 105, corY1: 111,
  botY0: 112, botY1: H - 2,
  passX0: BACK.openX0, passX1: BACK.openX1,
} as const;

/** What each floor is called on the service elevator, and its sixteen rooms (top band west to east, then bottom). */
export const BASEMENT_PLAN: Record<LowerBasement, { label: string; units: string[]; rooms: string[] }> = {
  B2: {
    label: "SECURITY & COLLECTIONS",
    units: ["B2-jail", "B2-corporate-security", "B2-collections"],
    rooms: ["CELL BLOCK A", "CELL BLOCK B", "SECURITY OFFICE", "ARMORY", "COLLECTIONS FLOOR", "COLLECTIONS OFFICE", "CASE FILES", "INTERVIEW ROOM",
      "INVESTIGATIONS", "EVIDENCE STORE", "EMERGENCY COMMS", "HOLDING", "COLLECTIONS AGENTS", "COLLECTIONS DIRECTOR", "BREAK ROOM", "LOCKER ROOM"],
  },
  B3: {
    label: "DISASTER RESPONSE",
    units: ["B3-disaster-response"],
    rooms: ["FIRE STATION", "ENGINE BAY", "INCINERATOR", "BIOHAZARD", "FLOOD RESPONSE", "OUTAGE DESK", "MAINTENANCE CREW", "MORGUE",
      "EQUIPMENT STORE", "DECON", "DISPATCH", "BUNK ROOM", "WORKSHOP", "PARTS STORE", "BREAK ROOM", "LOCKER ROOM"],
  },
  B4: {
    label: "VITAL SUPPLIES",
    units: ["B4-vital-supplies-storage"],
    rooms: ["WATER RESERVE", "FOOD RESERVE", "MEDICAL STORES", "FUEL STORE", "BEDDING STORE", "TOOL STORE", "BATTERY STORE", "RATION OFFICE",
      "COLD STORE", "DRY STORE", "INVENTORY OFFICE", "LOADING STORE", "QUARANTINE STORE", "SEED VAULT", "SPARE PARTS STORE", "BREAK ROOM"],
  },
  B5: {
    label: "POWER STATION",
    units: ["B5-power-station"],
    rooms: ["GENERATOR HALL A", "GENERATOR HALL B", "SWITCHGEAR", "CONTROL ROOM", "FUEL TANKS", "BATTERY BANK", "TRANSFORMERS", "POWER EXPORT DESK",
      "GENERATOR HALL C", "GENERATOR HALL D", "WORKSHOP", "LOG OFFICE", "CABLE STORE", "COOLING", "BREAK ROOM", "LOCKER ROOM"],
  },
  B6: {
    label: "WATER & PLUMBING",
    units: ["B6-water-pumping", "B6-plumbing-department"],
    rooms: ["PUMP HALL A", "PUMP HALL B", "FILTRATION", "CONTROL ROOM", "PLUMBING OFFICE", "PIPE STORE", "WATER TANKS", "PRESSURE ROOM",
      "SUMP", "TREATMENT", "WORKSHOP", "WATER LAB", "VALVE ROOM", "PARTS STORE", "BREAK ROOM", "LOCKER ROOM"],
  },
};

export type BasementRoom = { id: string; name: string; x0: number; x1: number; y0: number; y1: number; doorY: number };
/** The sixteen rooms of a lower basement, with their walls and the row their door is on. */
export function basementRooms(id: LowerBasement): BasementRoom[] {
  const west = [0, 26, 51, 77, BASE.passX0 - 1];
  const east = [BASE.passX1 + 1, 141, 166, 192, W - 1];
  const cols = [...[0, 1, 2, 3].map((k) => [west[k], west[k + 1]]), ...[0, 1, 2, 3].map((k) => [east[k], east[k + 1]])];
  const names = BASEMENT_PLAN[id].rooms;
  const out: BasementRoom[] = [];
  cols.forEach(([x0, x1], k) => out.push({ id: `${id}-r${k}`, name: names[k], x0, x1, y0: BASE.topY0, y1: BASE.corY0 - 1, doorY: BASE.topY0 }));
  cols.forEach(([x0, x1], k) => out.push({ id: `${id}-r${k + 8}`, name: names[k + 8], x0, x1, y0: BASE.corY1 + 1, y1: BASE.botY1 + 1, doorY: BASE.corY1 + 1 }));
  return out;
}

/** Where you step out of the service elevator (the back corridor, as on every floor). */
export const BASEMENT_EXIT = { x: 81, y: 14 } as const;

function rows(id: LowerBasement): string[] {
  const g = Array.from({ length: H }, () => Array.from({ length: W }, () => "."));
  const set = (x: number, y: number, c: string) => { if (y >= 0 && y < H && x >= 0 && x < W) g[y][x] = c; };
  for (let x = 0; x < W; x++) { set(x, 0, "#"); set(x, H - 1, "#"); }
  for (let y = 0; y < H; y++) { set(0, y, "#"); set(W - 1, y, "#"); }
  for (let x = 0; x < W; x++) set(x, BACK.wall2, "#");
  for (let x = BACK.openX0; x <= BACK.openX1; x++) set(x, BACK.wall2, ".");
  for (const x of [BACK.x0, BACK.x1]) for (let y = 0; y <= BACK.wall2; y++) set(x, y, "#");
  for (const b of CORE_BLOCKS) {
    if (b.kind === "elevator") continue; // the passenger cars stop at the lobby
    for (let x = b.x0; x <= b.x1; x++) { set(x, b.y0, "#"); set(x, b.y1, "#"); }
    for (let y = b.y0; y <= b.y1; y++) { set(b.x0, y, "#"); set(b.x1, y, "#"); }
    if (hasDoorTile(b)) set(b.doorX, b.doorY, "+");
  }
  // band walls (the passage between them stays open from the hall down to the cross corridor)
  for (let x = 0; x < W; x++) if (x < BASE.passX0 || x > BASE.passX1) { set(x, BASE.topY0, "#"); set(x, BASE.corY0 - 1, "#"); set(x, BASE.corY1 + 1, "#"); }
  for (const r of basementRooms(id)) {
    for (let y = r.y0; y <= r.y1; y++) { set(r.x0, y, "#"); set(r.x1, y, "#"); }
    const mid = Math.floor((r.x0 + r.x1) / 2);
    for (let d = -2; d <= 2; d++) {
      set(mid + d, r.doorY, "+");
      if (r.y0 === BASE.topY0) set(mid + d, r.y1, "+"); // top-band rooms also open onto the cross corridor
    }
  }
  return g.map((r) => r.join(""));
}

const prop = (id: string, sprite: string, x: number, y: number, solid = true, extra: Partial<SimProp> = {}): SimProp => ({ id, kind: extra.kind ?? "furniture", sprite, x, y, solid, ...extra });

/** What a room holds, by what it is for. */
function fitRoom(r: BasementRoom, out: SimProp[]): void {
  const n = r.name, mid = Math.floor((r.x0 + r.x1) / 2);
  const inTop = r.y0 === BASE.topY0;
  const y0 = r.y0 + 4, y1 = r.y1 - 4; // keep the door rows clear
  const p = (k: string, sprite: string, x: number, y: number, solid = true, extra: Partial<SimProp> = {}) => { if (x > r.x0 + 1 && x < r.x1 - 1 && y > r.y0 + 1 && y < r.y1 - 1) out.push(prop(`${r.id}-${k}`, sprite, x, y, solid, extra)); };
  const grid = (k: string, sprite: string, dx: number, dy: number, extra: Partial<SimProp> = {}) => {
    let i = 0;
    for (let y = y0 + 2; y <= y1 - 2; y += dy) for (let x = r.x0 + 4; x <= r.x1 - 4; x += dx) { if (Math.abs(x - mid) <= 2) continue; p(`${k}${i++}`, sprite, x, y, true, extra); }
  };
  out.push(prop(`${r.id}-sign`, `namesign-n-service-${n}`, mid, r.doorY, false, { kind: "sign" }));
  if (/^CELL BLOCK|^HOLDING/.test(n)) {
    // cells: a bed, a toilet and a sink each, behind a row of bars
    for (let x = r.x0 + 3, i = 0; x < r.x1 - 4; x += 5, i++) {
      p(`bed${i}`, "bed-hostel", x, y1 - 1); p(`wc${i}`, "toilet", x + 2, y1 - 1);
      for (let bx = x - 1; bx <= x + 3; bx++) p(`bars${i}-${bx}`, "cell-bars", bx, y1 - 6);
    }
    p("desk", "desk-terminal", mid, y0 + 2); p("chair", "chair-office", mid, y0 + 4);
  } else if (/ARMORY/.test(n)) {
    grid("lk", "lockers", 4, 6); p("safe", "safe", mid, y1 - 2);
  } else if (/LOCKER ROOM/.test(n)) {
    grid("lk", "lockers", 4, 8); p("bench", "bench-west", mid + 4, Math.floor((y0 + y1) / 2));
  } else if (/BREAK ROOM/.test(n)) {
    p("table", "table", mid, Math.floor((y0 + y1) / 2));
    for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) p(`ch${dx}${dy}`, "chair-office", mid + dx, Math.floor((y0 + y1) / 2) + dy);
    p("cooler", "cooler", r.x0 + 3, y0 + 1, true, { interaction: "cooler" }); p("vend", "vending-lobby", r.x1 - 3, y0 + 1, true, { interaction: "vending" });
    p("tv", "crt-tv", mid, y1 - 1);
  } else if (/BUNK/.test(n)) {
    grid("bed", "bed-hostel", 4, 5);
  } else if (/GENERATOR HALL/.test(n)) {
    grid("gen", "generator", 7, 10); p("panel", "console-1950", mid, y0 + 1);
  } else if (/PUMP HALL|SUMP|PRESSURE|WATER TANKS|FILTRATION|TREATMENT|VALVE|COOLING/.test(n)) {
    grid("pump", "pump", 6, 9); p("panel", "desk-terminal", mid, y0 + 1);
  } else if (/SWITCHGEAR|TRANSFORMERS|BATTERY BANK/.test(n)) {
    grid("sw", "lockers", 4, 6); p("panel", "console-1950", mid, y0 + 1);
  } else if (/FUEL/.test(n)) {
    grid("tank", "pump", 7, 9);
  } else if (/ENGINE BAY/.test(n)) {
    p("truck", "truck", mid, Math.floor((y0 + y1) / 2) + 1);
  } else if (/INCINERATOR/.test(n)) {
    for (let i = 0; i < 3; i++) p(`fire${i}`, "barrel-fire", r.x0 + 5 + i * 6, Math.floor((y0 + y1) / 2));
    p("desk", "desk-terminal", mid, y0 + 2);
  } else if (/MORGUE|BIOHAZARD|DECON/.test(n)) {
    grid("bed", "bed-hostel", 5, 6); p("sink", "sink", r.x0 + 3, y0 + 1);
  } else if (/COMMS|CONTROL ROOM|DISPATCH/.test(n)) {
    p("console", "console-1950", mid, y0 + 2);
    for (let i = 0; i < 4; i++) { p(`desk${i}`, "desk-terminal-amber", r.x0 + 4 + i * 5, y1 - 4); p(`chair${i}`, "chair-office", r.x0 + 4 + i * 5, y1 - 2); }
  } else if (/STORE|RESERVE|VAULT|FILES|EVIDENCE|WORKSHOP/.test(n)) {
    let i = 0;
    for (let y = y0 + 2; y <= y1 - 2; y += 5) for (let x = r.x0 + 4; x <= r.x1 - 4; x += 4) { if (Math.abs(x - mid) <= 2) continue; p(`st${i}`, i % 3 === 2 ? "pallet" : "crate", x, y); i++; }
    if (/WORKSHOP/.test(n)) p("bench", "table", mid, y0 + 2);
  } else {
    // offices: desks in rows with office chairs, a cooler, a plant
    for (let y = y0 + 2, i = 0; y <= y1 - 3; y += 6) for (let x = r.x0 + 4; x <= r.x1 - 4; x += 5, i++) { if (Math.abs(x - mid) <= 2) continue; p(`desk${i}`, "desk-terminal", x, y); p(`chair${i}`, "chair-office", x, y + 2); }
    p("cooler", "cooler", r.x1 - 3, inTop ? y1 - 1 : y1 - 1, true, { interaction: "cooler" }); p("plant", "plant", r.x0 + 3, y1 - 1);
  }
  // every room has its light
  p("light", "lamp-lit", r.x0 + 3, y0);
}

function props(id: LowerBasement): SimProp[] {
  const out: SimProp[] = [];
  for (const b of CORE_BLOCKS) {
    if (b.kind === "service_elevator") out.push({ id: b.id === "service-elevator" ? "lift-service" : "lift-service-2", kind: "service_elevator", sprite: coreSprite(b), x: b.doorX, y: b.doorY, solid: true, interaction: "lift" });
    else if (b.kind === "stairwell") out.push({ id: b.id === "stairwell-1" ? "stairs-north" : "stairs-south", kind: "stairwell", sprite: coreSprite(b), x: b.doorX, y: b.doorY, solid: true, interaction: "stairs" });
    else if (b.staffOnly) out.push({ id: `door-${b.id}`, kind: "glass-door", sprite: "glass-door-left", x: b.doorX, y: b.doorY, solid: true, interaction: "door", open: false, auto: true, lock: { method: "keycard", key: "service" } });
  }
  for (const r of basementRooms(id)) fitRoom(r, out);
  // the hall and the cross corridor are lit; a directory board by the passage
  for (let x = 12; x < W - 8; x += 24) { out.push(prop(`hall-light-${x}`, "pendant", x, BASE.hallY0 + 3, false)); out.push(prop(`cor-light-${x}`, "pendant", x, BASE.corY0 + 3, false)); }
  out.push(prop("basement-board", "directory", BASE.passX0 - 2, BASE.hallY1, true, { interaction: "directory" }));
  return out;
}

export function buildBasementFloor(id: LowerBasement): { data: FloorData } {
  const data: FloorData = {
    id: `floor-${id}`,
    label: `${id} · ${BASEMENT_PLAN[id].label}`,
    source: "data/basements.ts: the lower basement departments (from the Replit basement notes).",
    spawn: { ...BASEMENT_EXIT },
    rows: rows(id),
    rooms: [
      { id: `${id}-hall`, label: `${id} · HALL`, rect: [1, BASE.hallY0, W - 2, BASE.hallY1 - BASE.hallY0 + 1] },
      { id: `${id}-corridor`, label: `${id} · CORRIDOR`, rect: [1, BASE.corY0, W - 2, BASE.corY1 - BASE.corY0 + 1] },
      ...basementRooms(id).map((r) => ({ id: r.id, label: `${id} · ${r.name}`, rect: [r.x0 + 1, r.y0 + 1, r.x1 - r.x0 - 1, r.y1 - r.y0 - 1] as [number, number, number, number] })),
    ],
    props: props(id),
    restSeats: [],
  };
  return { data };
}

/** Where a department's people work: the rooms of its floor, by what the unit does (fallback: every room). */
export function unitRooms(id: LowerBasement, unitId: string): BasementRoom[] {
  const all = basementRooms(id);
  const want = unitId.endsWith("jail") ? /CELL|HOLDING|INTERVIEW/ : unitId.endsWith("collections") ? /COLLECTIONS|CASE FILES/ : unitId.endsWith("corporate-security") ? /SECURITY|ARMORY|INVESTIGATIONS|EVIDENCE|COMMS/ : unitId.endsWith("plumbing-department") ? /PLUMBING|PIPE|VALVE|PARTS|WORKSHOP/ : unitId.endsWith("water-pumping") ? /PUMP|SUMP|FILTRATION|TREATMENT|TANKS|PRESSURE|CONTROL|LAB/ : null;
  const mine = want ? all.filter((r) => want.test(r.name)) : all.filter((r) => !/LOCKER|BREAK/.test(r.name));
  return mine.length ? mine : all;
}
