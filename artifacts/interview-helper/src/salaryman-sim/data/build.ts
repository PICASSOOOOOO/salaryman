/**
 * Building out a suite you hold: walls, doors, desks and furniture, each bought and placed one tile at a time
 * inside your own suite. Later, shops sell these and NPCs with jobs do the building; this is the basic rule set.
 */
import type { SimProp } from "../engine/types";
import { PLATE } from "./tower-floors";

export type PieceType = "wall" | "door" | "desk" | "chair" | "plant";
export type Piece = { id: string; type: PieceType; x: number; y: number };
export type CatalogItem = { type: PieceType; label: string; priceFiat: number; kind: string; sprite: string; solid: boolean; interaction?: SimProp["interaction"]; open?: boolean };

export const CATALOG: readonly CatalogItem[] = [
  { type: "wall", label: "WALL", priceFiat: 40, kind: "glass-panel", sprite: "glass-panel-west", solid: true },
  { type: "door", label: "DOOR", priceFiat: 90, kind: "glass-door", sprite: "glass-door-left", solid: true, interaction: "door", open: false },
  { type: "desk", label: "DESK", priceFiat: 120, kind: "desk", sprite: "reception-desk", solid: true },
  { type: "chair", label: "CHAIR", priceFiat: 45, kind: "seating", sprite: "chair-south", solid: true },
  { type: "plant", label: "PLANT", priceFiat: 25, kind: "plant", sprite: "plant-west", solid: true },
];
export const catalogItem = (type: string) => CATALOG.find((c) => c.type === type);
/** Taking a piece back returns half its price. */
export const refundFiat = (type: PieceType) => Math.floor((catalogItem(type)?.priceFiat ?? 0) / 2);

export type Rect = { x0: number; y0: number; x1: number; y1: number };

/** The interior of a suite on the shared plate, from its slot id ("03-05" is floor 3, suite 5). */
export function suiteRect(slotId: string): Rect | null {
  const m = /^(\d{2})-(\d{2})$/.exec(slotId);
  if (!m) return null;
  const index = Number(m[2]) - 1;
  if (index < 0 || index > 7) return null;
  const col = index % 4;
  const walls = [3, 117, 231, 345, 459];
  const north = index < 4;
  return { x0: walls[col] + 1, x1: walls[col + 1] - 1, y0: north ? 1 : PLATE.southWall + 1, y1: north ? PLATE.northWall - 1 : PLATE.height - 2 };
}
export const insideRect = (r: Rect, x: number, y: number) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;

export type PlaceResult = { ok: false; reason: "outside" | "taken" | "short" | "unknown" } | { ok: true; piece: Piece; fromCash: number; fromBank: number };

/** `blocked` is true when something already stands on the tile (a prop, a person or a wall). Paid from cash then bank, never into debt. */
export function placePiece(slotId: string, type: string, x: number, y: number, existing: readonly Piece[], blocked: boolean, cash: number, bank: number): PlaceResult {
  const item = catalogItem(type);
  const rect = suiteRect(slotId);
  if (!item || !rect) return { ok: false, reason: "unknown" };
  if (!insideRect(rect, x, y)) return { ok: false, reason: "outside" };
  if (blocked || existing.some((p) => p.x === x && p.y === y)) return { ok: false, reason: "taken" };
  if (cash + bank < item.priceFiat) return { ok: false, reason: "short" };
  const fromCash = Math.min(cash, item.priceFiat);
  const nextId = existing.reduce((m, p) => Math.max(m, Number(p.id.replace("built-", "")) || 0), 0) + 1;
  return { ok: true, piece: { id: `built-${nextId}`, type: item.type, x, y }, fromCash, fromBank: item.priceFiat - fromCash };
}

export function pieceToProp(p: Piece): SimProp | null {
  const item = catalogItem(p.type);
  if (!item) return null;
  return { id: p.id, kind: item.kind, sprite: item.sprite, x: p.x, y: p.y, solid: item.solid, ...(item.interaction ? { interaction: item.interaction, open: item.open ?? false } : {}) };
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
    out.push({ id: o.id, type: o.type as PieceType, x: o.x as number, y: o.y as number });
  }
  return out;
}
