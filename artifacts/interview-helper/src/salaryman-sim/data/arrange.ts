/**
 * ARRANGE (user, Dec 23: "suites should be able to place objects anywhere on their floor plan with different configs"):
 * pick up any piece in your suite, put it down on any free tile, turn it, send it to B1 or bring one up, and keep several
 * arrangements of the same suite to switch between. Moving what you own is free; nothing here buys anything.
 */
import { propHalfWidth } from "../engine/world";
import { catalogItem, insideRect, suiteRect, type Piece, type PieceType } from "./build";
import { suiteFrame } from "./suite-plans";
import type { Warehouse } from "./warehouse";

export type Face = "n" | "s" | "e" | "w";
const flat = (t: string) => t === "rug" || t === "rugsm";
const OTHER_WAY: Partial<Record<PieceType, PieceType>> = { wall: "wallv", wallv: "wall", door: "doorv", doorv: "door" };
/** The way a piece faces before anyone turns it. */
export const restFace = (type: string): Face => (type === "sofa" ? "n" : "s");
export const isWide = (type: string) => propHalfWidth(catalogItem(type)?.sprite ?? "") > 0;

/** The tiles a piece stands on: desks and sofas are three wide, along whichever way they are turned. */
export function footprint(p: { type: string; x: number; y: number; face?: Face }): Array<{ x: number; y: number }> {
  const h = propHalfWidth(catalogItem(p.type)?.sprite ?? ""), up = p.face === "e" || p.face === "w";
  const out: Array<{ x: number; y: number }> = [];
  for (let d = -h; d <= h; d++) out.push(up ? { x: p.x, y: p.y + d } : { x: p.x + d, y: p.y });
  return out;
}
/** Why a piece can't stand there, or null when it can. The tile inside the front door always stays clear. */
export function cantStand(slotId: string, pieces: readonly Piece[], p: Piece): "outside" | "door" | "taken" | null {
  const r = suiteRect(slotId), f = suiteFrame(slotId);
  if (!r || !f) return "outside";
  const mine = footprint(p);
  if (mine.some((t) => !insideRect(r, t.x, t.y))) return "outside";
  const mat = f.at(f.aisle, 0);
  if (!flat(p.type) && mine.some((t) => t.x === mat.x && t.y === mat.y)) return "door";
  for (const o of pieces) {
    if (o.id === p.id || flat(o.type) !== flat(p.type)) continue;
    if (mine.some((t) => t.x === o.x && t.y === o.y) || footprint(o).some((t) => t.x === p.x && t.y === p.y)) return "taken";
  }
  return null;
}
/** A quarter turn. Walls and doors swap between their two directions. */
export function turned(p: Piece): Piece {
  const swap = OTHER_WAY[p.type];
  if (swap) return { ...p, type: swap };
  const order: Face[] = ["s", "w", "n", "e"];
  return { ...p, face: order[(order.indexOf(p.face ?? restFace(p.type)) + 1) % 4] };
}
/** The piece on a tile: furniture before the rug under it. */
export function pieceAt(pieces: readonly Piece[], x: number, y: number): Piece | undefined {
  const hits = pieces.filter((p) => footprint(p).some((t) => t.x === x && t.y === y));
  return hits.find((p) => p.x === x && p.y === y && !flat(p.type)) ?? hits.find((p) => !flat(p.type)) ?? hits[0];
}
export const nextId = (pieces: readonly { id: string }[]) => `built-${pieces.reduce((m, p) => Math.max(m, Number(p.id.replace("built-", "")) || 0), 0) + 1}`;

/** Pieces nobody can get to from the front door (walled in by furniture). A warning, never a refusal. */
export function sealedOff(slotId: string, pieces: readonly Piece[]): Piece[] {
  const r = suiteRect(slotId), f = suiteFrame(slotId);
  if (!r || !f) return [];
  const solid = new Set<string>();
  for (const p of pieces) if (catalogItem(p.type)?.solid && !/^door/.test(p.type)) for (const t of footprint(p)) solid.add(`${t.x},${t.y}`);
  const st = f.at(f.aisle, 0), seen = new Set([`${st.x},${st.y}`]), q = [st];
  while (q.length) { const c = q.pop()!; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = c.x + a, y = c.y + b, k = `${x},${y}`; if (!insideRect(r, x, y) || solid.has(k) || seen.has(k)) continue; seen.add(k); q.push({ x, y }); } }
  return pieces.filter((p) => !/^(wall|rug)/.test(p.type) && !footprint(p).some((t) => [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => seen.has(`${t.x + a},${t.y + b}`))));
}

export type Arrangement = { id: string; name: string; slotId: string; pieces: Piece[] };
export const ARRANGE_MAX = 6;
const KEY = "salaryman.suite.arrangements";
export function loadArrangements(): Arrangement[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]") as Arrangement[];
    return Array.isArray(v) ? v.filter((a) => a && typeof a.id === "string" && typeof a.slotId === "string" && Array.isArray(a.pieces)) : [];
  } catch { return []; }
}
export function saveArrangements(v: readonly Arrangement[]): void { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch { /* full */ } }

/**
 * Switch a suite to a saved arrangement using only what you own: what stands now plus what waits in B1. The same piece keeps
 * its id where it can (an office door stays the same door, with whoever it was given to). What the arrangement doesn't use
 * goes to B1; what you no longer own is left out and counted. A bare desk may be stood in for by a desk with a terminal.
 */
export function switchTo(want: readonly Piece[], built: readonly Piece[], warehouse: Warehouse): { built: Piece[]; warehouse: Warehouse; missing: PieceType[] } {
  const pool = [...built], store: Warehouse = { ...warehouse }, out: Array<Piece | null> = want.map(() => null), missing: PieceType[] = [];
  const settle = (i: number, k: number) => { const [had] = pool.splice(k, 1); out[i] = { ...want[i], id: had.id, type: had.type, ...(had.occName ? { occName: had.occName } : {}), ...(had.gate ? { gate: had.gate } : {}) }; };
  const passes: Array<(w: Piece, b: Piece) => boolean> = [
    (w, b) => b.id === w.id && b.type === w.type,
    (w, b) => b.type === w.type && b.x === w.x && b.y === w.y,
    (w, b) => b.type === w.type,
  ];
  for (const same of passes) want.forEach((w, i) => { if (!out[i]) { const k = pool.findIndex((b) => same(w, b)); if (k >= 0) settle(i, k); } });
  want.forEach((w, i) => {
    if (out[i]) return;
    if ((store[w.type] ?? 0) > 0) { store[w.type] = store[w.type]! - 1; if (!store[w.type]) delete store[w.type]; const { occName: _o, gate: _g, ...rest } = w; out[i] = { ...rest, id: "" }; return; }
    const k = w.type === "desk" ? pool.findIndex((b) => /^desk/.test(b.type)) : -1;
    if (k >= 0) settle(i, k); else missing.push(w.type);
  });
  const done = out.filter((p): p is Piece => !!p);
  for (const p of pool) store[p.type] = (store[p.type] ?? 0) + 1;
  let n = Math.max(0, ...[...done, ...built].map((p) => Number(p.id.replace("built-", "")) || 0));
  return { built: done.map((p) => (p.id ? p : { ...p, id: `built-${++n}` })), warehouse: store, missing };
}
