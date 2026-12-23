/**
 * The office radio (user, Dec 23: "offices should be quiet; the radio should be in the executive suite, default off"; "obvious
 * on the map so the user can find it"; "hard to toggle and change station"). An office has one radio, in the owner's room,
 * and it is off until someone switches it on. The hall's radios and TVs are never heard inside an office.
 */
import { footprint, sealedOff } from "./arrange";
import { insideRect, suiteRect, type Piece, type PieceType } from "./build";
import { roomBehind, type Rect } from "./privacy";
import { STATIONS, type Tuning } from "./stations";
import { suiteFrame } from "./suite-plans";

type Spot = { x: number; y: number };
type Bare = { type: PieceType; x: number; y: number; plate?: string };
export const EXEC_PLATE = "CEO · OWNER";

/** The door of the owner's room: plated CEO · OWNER, or in a small office built before those had plates, its one inner door. */
export function execDoor(pieces: readonly Bare[]): Bare | null {
  const doors = pieces.filter((p) => /^door/.test(p.type)), plated = doors.find((p) => p.plate === EXEC_PLATE);
  if (plated) return plated;
  const plain = doors.filter((p) => !p.plate);
  return plain.length === 1 && !doors.some((p) => p.plate && p.plate !== "PARKING") ? plain[0] : null;
}
/** The owner's room. Null in a layout without one. */
export function execRoom(slotId: string, pieces: readonly Bare[]): Rect | null {
  const d = execDoor(pieces);
  return d ? roomBehind(slotId, pieces, d) : null;
}
/** Where the radio goes: against a wall of the owner's room, away from its door, blocking nobody. Without an owner's room,
 *  the deepest free spot beside a desk (or simply the back wall). `swap` is the plant, lamp or cooler that makes way for it
 *  in a room with no floor to spare. */
export function officeRadioSpot(slotId: string, pieces: readonly Bare[]): (Spot & { swap?: number }) | null {
  const r = suiteRect(slotId), f = suiteFrame(slotId);
  if (!r || !f) return null;
  const all = pieces.map((p, i) => ({ ...p, id: `p${i}` })) as Piece[];
  const taken = new Set<string>();
  for (const p of all) for (const t of footprint(p)) taken.add(`${t.x},${t.y}`);
  const free = (x: number, y: number) => insideRect(r, x, y) && !taken.has(`${x},${y}`);
  const room = execRoom(slotId, pieces);
  const from = room ? execDoor(pieces)! : f.at(f.aisle, 0);
  const box = room ?? r;
  const wall = (x: number, y: number) => x === box.x0 || x === box.x1 || y === box.y0 || y === box.y1;
  const desks = pieces.filter((p) => /^desk/.test(p.type));
  const spots: Array<Spot & { s: number }> = [];
  for (let y = box.y0; y <= box.y1; y++) for (let x = box.x0; x <= box.x1; x++) {
    const d = Math.abs(x - from.x) + Math.abs(y - from.y);
    if (!free(x, y) || d < 3) continue;
    const byDesk = desks.some((q) => Math.abs(q.x - x) <= 2 && Math.abs(q.y - y) <= 1);
    spots.push({ x, y, s: d + (wall(x, y) ? 100 : 0) + (byDesk ? 4 : 0) });
  }
  spots.sort((a, b) => b.s - a.s);
  const before = sealedOff(slotId, all).length;
  for (const s of spots.slice(0, 40)) {
    const next = [...all, { id: "radio", type: "radio", x: s.x, y: s.y } as Piece];
    if (sealedOff(slotId, next).length <= before) return { x: s.x, y: s.y };
  }
  for (const t of ["plant", "lamp", "cooler"]) {
    const i = pieces.findIndex((p) => p.type === t && insideRect(box, p.x, p.y));
    if (i >= 0) return { x: pieces[i].x, y: pieces[i].y, swap: i };
  }
  return null;
}
/** Every layout ends with its one radio in the owner's room; any other a layout drew is left out. */
export function withRadio<T extends Bare>(slotId: string, pieces: T[]): T[] {
  const rest = pieces.filter((p) => p.type !== "radio");
  if (!rest.length) return rest;
  const at = officeRadioSpot(slotId, rest);
  return at ? [...rest.filter((_, i) => i !== at.swap), { type: "radio", x: at.x, y: at.y } as T] : rest;
}
/** An office that already stands: its radio moves to the owner's room (or one is put there, free); spare ones go to B1. */
export function settleRadio(slotId: string, built: readonly Piece[], id: () => string): { built: Piece[]; toB1: PieceType[]; changed: boolean } {
  const radios = built.filter((p) => p.type === "radio"), room = execRoom(slotId, built);
  const there = radios.find((p) => !room || insideRect(room, p.x, p.y));
  const others = radios.filter((p) => p !== there);
  if (there && !others.length) return { built: [...built], toB1: [], changed: false };
  const rest = built.filter((p) => p.type !== "radio");
  if (there) return { built: [...rest, there], toB1: others.map((p) => p.type), changed: true };
  const at = officeRadioSpot(slotId, rest);
  if (!at) return { built: [...built], toB1: [], changed: false };
  const mine = others[0], out = at.swap === undefined ? undefined : rest[at.swap], spot = { x: at.x, y: at.y };
  return { built: [...rest.filter((p) => p !== out), mine ? { ...mine, ...spot } : { id: id(), type: "radio", ...spot }], toB1: [...others.slice(1).map((p) => p.type), ...(out ? [out.type] : [])], changed: true };
}

/** Which offices have their music on. Off unless someone switched it on. */
const KEY = "salaryman.office.radio";
export function loadOfficeMusic(): Record<string, boolean> { try { const v = JSON.parse(localStorage.getItem(KEY) ?? "{}"); return v && typeof v === "object" ? v : {}; } catch { return {}; } }
export function saveOfficeMusic(v: Record<string, boolean>): void { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* private */ } }

export type SoundSet = Spot & { slot: string | null; room: number };
/**
 * What a listener hears of one set: null for silence. In an office you hear only that office's own radio, if it is on;
 * outside, the hall's sets (if on) and any office's that is. Through an office's inner walls it is faint.
 */
export function heard(set: SoundSet, me: { slot: string | null; room: number }, hallOn: boolean, offices: Record<string, boolean>): { factor: number; muffle: number } | null {
  if (me.slot && set.slot !== me.slot) return null;
  if (!(set.slot ? offices[set.slot] : hallOn)) return null;
  return set.slot && set.slot === me.slot && set.room !== me.room ? { factor: 0.25, muffle: 0.7 } : { factor: 1, muffle: 0 };
}
/** The next (or previous) station on the dial. */
export function dial(t: Tuning, step: 1 | -1): Tuning {
  const i = t.kind === "station" ? STATIONS.findIndex((s) => s.id === t.stationId) : -1;
  return { kind: "station", stationId: STATIONS[(Math.max(0, i) + (i < 0 ? 0 : step) + STATIONS.length) % STATIONS.length].id };
}
