/**
 * The CITY WAREHOUSE on B1 (user, Dec 17): furniture and electronics bought in the tower (HAUS NOIR, VOLTAGE ALLEY, VEND
 * KING) are shipped here, not carried. From BUILD in your own suite you place them; taking a piece back sends it
 * here again. Saved with the account save (every salaryman.* key travels between devices).
 */
import { catalogItem, type PieceType } from "./build";

export const WAREHOUSE_KEY = "salaryman.sim.warehouse";
export type Warehouse = Partial<Record<PieceType, number>>;
export function loadWarehouse(): Warehouse {
  try {
    const raw = JSON.parse(localStorage.getItem(WAREHOUSE_KEY) ?? "{}") as Record<string, unknown>;
    const out: Warehouse = {};
    for (const [k, v] of Object.entries(raw)) if (catalogItem(k) && Number.isInteger(v) && (v as number) > 0) out[k as PieceType] = v as number;
    return out;
  } catch { return {}; }
}
export function saveWarehouse(w: Warehouse): void { try { localStorage.setItem(WAREHOUSE_KEY, JSON.stringify(w)); } catch { /* private mode */ } }
export const stored = (w: Warehouse, t: PieceType) => w[t] ?? 0;
export const shipIn = (w: Warehouse, t: PieceType, n = 1): Warehouse => ({ ...w, [t]: stored(w, t) + n });
export function takeOut(w: Warehouse, t: PieceType): Warehouse | null {
  const n = stored(w, t);
  if (n <= 0) return null;
  const next = { ...w, [t]: n - 1 };
  if (next[t] === 0) delete next[t];
  return next;
}
