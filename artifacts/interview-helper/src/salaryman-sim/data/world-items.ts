// Items stay where they are (user, Dec 17: "all items in the universe need to be persistent"): litter, anything
// dropped, money on the floor and the hall lamps (dead or fixed) are kept per floor and come back when you return.
// Saved on the device for now; the server takes this over when the world runs there.
import type { SimProp } from "../engine/types";

export const ITEMS_KEY = "salaryman.sim.items";
const KEPT = /^(litter-|lamp-|cash-|park-|leak-|tag-|liftpanel-|air-|fuse-|missing-)/;
export type KeptItem = Pick<SimProp, "id" | "kind" | "sprite" | "x" | "y" | "solid" | "interaction" | "fiat">;

export const isKept = (p: SimProp) => KEPT.test(p.id);
export function keep(p: SimProp): KeptItem {
  return { id: p.id, kind: p.kind, sprite: p.sprite, x: p.x, y: p.y, solid: p.solid, ...(p.interaction ? { interaction: p.interaction } : {}), ...(p.fiat ? { fiat: p.fiat } : {}) };
}
type Store = Record<string, KeptItem[]>;
function read(): Store { try { const s = JSON.parse(localStorage.getItem(ITEMS_KEY) ?? "{}"); return s && typeof s === "object" ? s : {}; } catch { return {}; } }
export function loadItems(floorId: string): KeptItem[] { const list = read()[floorId]; return Array.isArray(list) ? list.slice(0, 400) : []; }
export function saveItems(floorId: string, props: Iterable<SimProp>): void {
  const s = read();
  s[floorId] = [...props].filter(isKept).map(keep).slice(0, 400);
  try { localStorage.setItem(ITEMS_KEY, JSON.stringify(s)); } catch { /* full or private */ }
}
