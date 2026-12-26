/**
 * Building out a suite you hold: walls, doors, desks and furniture, each bought and placed one tile at a time
 * inside your own suite. Later, shops sell these and NPCs with jobs do the building; this is the basic rule set.
 */
import type { SimProp } from "../engine/types";
import { PLATE, suitesFor, unitGeom } from "./tower-floors";

export type PieceType = "wall" | "door" | "desk" | "chair" | "plant" | "sofa" | "lamp" | "cooler" | "table" | "radio" | "rug" | "rugsm" | "wallv" | "doorv" | "deskterm" | "terminal" | "atm" | "vending" | "tv" | "safe" | "safesm" | "safebig" | "locker" | "closet" | "stereo" | "bar" | "stool" | "pooltable" | "chess" | "arcade" | "payphone" | "copier" | "console" | "fax" | "termamber" | "termcyan" | "deskamber" | "deskcyan" | "termatomic" | "deskatomic" | "termblack" | "deskblack" | "workbench" | "conveyor" | "drillpress" | "lathe" | "packer";
export type Piece = { id: string; type: PieceType; x: number; y: number; /** which way it faces: machines in a layout face into the room, and you can turn any piece (ARRANGE) */ face?: "n" | "s" | "e" | "w"; /** door plate naming the room behind a door */ plate?: string; /** privacy (user, Dec 18): the room behind this door is fogged to anyone outside it */ priv?: boolean; /** a garage door's lock key (data/parking.ts) */ gate?: string; /** whose office this door opens (user, Dec 21): the name only, set by the holder on the city server */ occName?: string };
export type CatalogItem = { type: PieceType; label: string; priceFiat: number; kind: string; sprite: string; solid: boolean; interaction?: SimProp["interaction"]; open?: boolean; auto?: boolean };

import { COST_STRAIN } from "./strain";
const BASE_CATALOG: readonly CatalogItem[] = [
  // office walls are thin partitions (user, Dec 18: "walls shouldn't be that thick"), one for each direction
  { type: "wall", label: "WALL", priceFiat: 40, kind: "office-wall", sprite: "office-wall-h", solid: true },
  { type: "wallv", label: "WALL", priceFiat: 40, kind: "office-wall", sprite: "office-wall-v", solid: true },
  { type: "door", label: "DOOR", priceFiat: 90, kind: "glass-door", sprite: "slidedoor-h", solid: true, interaction: "door", open: false, auto: true },
  { type: "doorv", label: "DOOR", priceFiat: 90, kind: "glass-door", sprite: "slidedoor-v", solid: true, interaction: "door", open: false, auto: true },
  // furniture and electronics at the shops' own prices (HAUS NOIR, VOLTAGE ALLEY): no cheaper way round the shops
  { type: "desk", label: "DESK", priceFiat: 900, kind: "desk", sprite: "desk", solid: true },
  // gear (user, Dec 18: "equipment, optional gear: water cooler, ATM, VEND KING, terminals for each desk, safes, lockers,
  // closets, couches, TVs"): bought at the shops, shipped to the B1 warehouse, placed in your suite by the crew
  // terminals are expensive and never come with a layout (user, Dec 18); each model has its own screen and perks (data/terminals.ts)
  { type: "deskterm", label: "DESK WITH BEIGE 80", priceFiat: 7400, kind: "desk", sprite: "desk-terminal", solid: true, interaction: "terminal" },
  { type: "terminal", label: "BEIGE 80 TERMINAL", priceFiat: 6500, kind: "desk", sprite: "desk-terminal", solid: true },
  { type: "deskamber", label: "DESK WITH AMBERLINE 2", priceFiat: 18900, kind: "desk", sprite: "desk-terminal-amber", solid: true, interaction: "terminal" },
  { type: "termamber", label: "AMBERLINE 2 TERMINAL", priceFiat: 18000, kind: "desk", sprite: "desk-terminal-amber", solid: true },
  { type: "deskcyan", label: "DESK WITH KESTREL 9", priceFiat: 42900, kind: "desk", sprite: "desk-terminal-cyan", solid: true, interaction: "terminal" },
  { type: "deskatomic", label: "DESK WITH ATOMIC ANNIVERSARY", priceFiat: 60900, kind: "desk", sprite: "desk-terminal-atomic", solid: true, interaction: "terminal" },
  { type: "termatomic", label: "ATOMIC ANNIVERSARY TERMINAL", priceFiat: 60000, kind: "desk", sprite: "desk-terminal-atomic", solid: true },
  { type: "deskblack", label: "DESK WITH LOW CITY EDITION", priceFiat: 75900, kind: "desk", sprite: "desk-terminal-black", solid: true, interaction: "terminal" },
  { type: "termblack", label: "LOW CITY EDITION TERMINAL", priceFiat: 75000, kind: "desk", sprite: "desk-terminal-black", solid: true },
  { type: "termcyan", label: "KESTREL 9 TERMINAL", priceFiat: 42000, kind: "desk", sprite: "desk-terminal-cyan", solid: true },
  { type: "atm", label: "CASH MACHINE", priceFiat: 25000, kind: "atm", sprite: "atm-lobby", solid: true, interaction: "atm" },
  { type: "vending", label: "VEND KING", priceFiat: 8000, kind: "vending", sprite: "vending-lobby", solid: true, interaction: "vending" },
  { type: "payphone", label: "PAYPHONE", priceFiat: 1500, kind: "payphone", sprite: "payphone-lobby", solid: true, interaction: "payphone" },
  { type: "tv", label: "CRT TV", priceFiat: 600, kind: "tv", sprite: "crt-tv", solid: true, interaction: "radio" },
  { type: "safe", label: "SAFE", priceFiat: 4000, kind: "safe", sprite: "safe", solid: true, interaction: "safe" },
  // three sizes (user, Dec 23: "sell a big safe from a store and small safe from the VEND KING"); what each holds is in data/safe.ts
  { type: "safesm", label: "SMALL SAFE", priceFiat: 900, kind: "safe", sprite: "safe-small", solid: true, interaction: "safe" },
  { type: "safebig", label: "BIG SAFE", priceFiat: 16000, kind: "safe", sprite: "safe-big", solid: true, interaction: "safe" },
  { type: "locker", label: "LOCKERS", priceFiat: 1500, kind: "locker", sprite: "lockers", solid: true },
  { type: "closet", label: "CLOSET", priceFiat: 800, kind: "closet", sprite: "closet", solid: true },
  { type: "chair", label: "OFFICE CHAIR", priceFiat: 400, kind: "seating", sprite: "chair-office", solid: true },
  // the fun rooms (user, Dec 18: "break rooms, game rooms, bars"): a bar counter and stools, a pool table, an arcade cabinet
  { type: "bar", label: "BAR COUNTER", priceFiat: 1400, kind: "desk", sprite: "bar-counter", solid: true },
  { type: "stool", label: "BAR STOOL", priceFiat: 180, kind: "seating", sprite: "chair-stool", solid: true },
  { type: "pooltable", label: "POOL TABLE", priceFiat: 2600, kind: "table", sprite: "pool-table", solid: true, interaction: "pool" },
  { type: "chess", label: "CHESS TABLE", priceFiat: 900, kind: "table", sprite: "chess-table", solid: true, interaction: "chess" },
  { type: "arcade", label: "ARCADE CABINET", priceFiat: 1800, kind: "decor", sprite: "arcade-cabinet", solid: true, interaction: "arcade" },
  // substantial office furniture (user, Dec 18: "phones, paper and fax machines need furniture, same as a copy machine")
  { type: "copier", label: "COPY MACHINE", priceFiat: 3200, kind: "decor", sprite: "copier", solid: true },
  // a 1950s terminal station before microchips (user, Dec 18): a wall of tape reels, dials and lamps over a slanted desk
  { type: "console", label: "TERMINAL STATION", priceFiat: 95000, kind: "decor", sprite: "console-1950", solid: true, interaction: "terminal" },
  { type: "fax", label: "FAX MACHINE", priceFiat: 900, kind: "decor", sprite: "fax", solid: true },
  { type: "sofa", label: "SOFA", priceFiat: 1200, kind: "seating", sprite: "sofa-south", solid: true },
  { type: "table", label: "COFFEE TABLE", priceFiat: 300, kind: "table", sprite: "table", solid: true },
  { type: "lamp", label: "FLOOR LAMP", priceFiat: 220, kind: "lamp", sprite: "floorlamp", solid: true },
  { type: "cooler", label: "WATER COOLER", priceFiat: 3000, kind: "cooler", sprite: "cooler", solid: true, interaction: "cooler" },
  { type: "radio", label: "RADIO", priceFiat: 150, kind: "radio", sprite: "radio", solid: true, interaction: "radio" },
  { type: "stereo", label: "STEREO SYSTEM", priceFiat: 2400, kind: "radio", sprite: "radio-stereo", solid: true, interaction: "radio" },
  { type: "rug", label: "PERSIAN RUG", priceFiat: 1800, kind: "rug", sprite: "rug-garnet-6x4", solid: false },
  { type: "rugsm", label: "SMALL RUG", priceFiat: 600, kind: "rug", sprite: "rug-rust-3x2", solid: false },
  { type: "plant", label: "PLANT", priceFiat: 25, kind: "plant", sprite: "plant-west", solid: true },
  // factory equipment (user, Dec 21: "factory equipment stores that sell equipment to any manufacturers who start businesses")
  { type: "workbench", label: "WORKBENCH", priceFiat: 1600, kind: "factory", sprite: "workbench", solid: true },
  { type: "packer", label: "PACKING STATION", priceFiat: 3500, kind: "factory", sprite: "packer", solid: true },
  { type: "conveyor", label: "CONVEYOR", priceFiat: 4800, kind: "factory", sprite: "conveyor", solid: true },
  { type: "drillpress", label: "DRILL PRESS", priceFiat: 7500, kind: "factory", sprite: "drillpress", solid: true },
  { type: "lathe", label: "INDUSTRIAL LATHE", priceFiat: 18000, kind: "factory", sprite: "lathe", solid: true },
];
/** furniture and gear carry the cost strain (data/strain.ts) */
export const CATALOG: readonly CatalogItem[] = BASE_CATALOG.map((c) => ({ ...c, priceFiat: Math.round(c.priceFiat * COST_STRAIN) }));
export const catalogItem = (type: string) => CATALOG.find((c) => c.type === type);
/** Taking a piece back returns half its price. */
export const refundFiat = (type: PieceType) => Math.floor((catalogItem(type)?.priceFiat ?? 0) / 2);

export type Rect = { x0: number; y0: number; x1: number; y1: number };

/** The interior of a suite on the shared plate, from its slot id ("03-05" is floor 3, suite 5). */
export function suiteRect(slotId: string): Rect | null {
  const m = /^(\d{2})-(\d{2})$/.exec(slotId);
  if (!m) return null;
  const index = Number(m[2]) - 1;
  const edges = m[1] === "01" ? PLATE.lobbyEdges : PLATE.upperEdges;
  if (index < 0 || index >= suitesFor(edges)) return null;
  const u = unitGeom(index, edges);
  return { x0: u.x0, x1: u.x1, y0: u.y0, y1: u.y1 };
}
export const insideRect = (r: Rect, x: number, y: number) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;

export type PlaceResult = { ok: false; reason: "outside" | "taken" | "short" | "unknown" } | { ok: true; piece: Piece; fromCash: number; fromBank: number };

/** `blocked` is true when something already stands on the tile (a prop, a person or a wall). Paid from cash then bank, never into debt. */
export function placePiece(slotId: string, type: string, x: number, y: number, existing: readonly Piece[], blocked: boolean, cash: number, bank: number, inWarehouse = 0): PlaceResult {
  const item = catalogItem(type);
  const rect = suiteRect(slotId);
  if (!item || !rect) return { ok: false, reason: "unknown" };
  if (!insideRect(rect, x, y)) return { ok: false, reason: "outside" };
  if (blocked || existing.some((p) => p.x === x && p.y === y)) return { ok: false, reason: "taken" };
  // already bought and waiting in the city warehouse: it comes up free
  const price = inWarehouse > 0 ? 0 : item.priceFiat;
  if (cash + bank < price) return { ok: false, reason: "short" };
  const fromCash = Math.min(cash, price);
  const nextId = existing.reduce((m, p) => Math.max(m, Number(p.id.replace("built-", "")) || 0), 0) + 1;
  return { ok: true, piece: { id: `built-${nextId}`, type: item.type, x, y }, fromCash, fromBank: price - fromCash };
}

export function pieceToProp(p: Piece): SimProp | null {
  const item = catalogItem(p.type);
  if (!item) return null;
  const sprite = p.face && /^(atm|vending|payphone)/.test(item.sprite) ? `${item.sprite}-${p.face}` : item.sprite;
  return { ...(p.plate ? { plate: p.occName ? `${p.plate} · ${p.occName}` : p.plate } : {}), ...(p.priv ? { priv: true } : {}), ...(p.gate ? { lock: { method: "passcode" as const, key: p.gate }, auto: true } : {}), id: p.id, kind: item.kind, sprite, ...(p.face && sprite === item.sprite ? { face: p.face } : {}), x: p.x, y: p.y, solid: item.solid, ...(item.interaction ? { interaction: item.interaction, open: item.open ?? false } : {}) };
}

/** Reads saved pieces defensively. */
export function parsePieces(raw: unknown): Piece[] {
  if (!Array.isArray(raw)) return [];
  const out: Piece[] = [];
  for (const r of raw.slice(0, 2000)) {
    if (!r || typeof r !== "object") continue;
    const o = r as Record<string, unknown>;
    if (typeof o.id !== "string" || typeof o.type !== "string" || !catalogItem(o.type)) continue;
    if (!Number.isInteger(o.x) || !Number.isInteger(o.y)) continue;
    const face = o.face === "n" || o.face === "s" || o.face === "e" || o.face === "w" ? o.face : undefined;
    const plate = typeof o.plate === "string" ? o.plate.slice(0, 24) : undefined;
    out.push({ id: o.id, type: o.type as PieceType, x: o.x as number, y: o.y as number, ...(face ? { face } : {}), ...(plate ? { plate } : {}), ...(o.priv === true ? { priv: true } : {}), ...(typeof o.gate === "string" && /^garage:\d{2}-\d{2}:[0-9a-z]{1,10}$/.test(o.gate) ? { gate: o.gate } : {}) });
  }
  return out;
}
