// One world for everyone in the same city (user, Dec 17): what lies on a floor lives on the server. Each client keeps
// a picture of what the server last told it (`known`); every few seconds it fetches what changed since, then sends
// what it changed itself (new litter, drops, a lamp fixed, a piece binned). Dropped cash is claimed: only the first
// claim pays. The device copy (world-items) stays as the offline fallback.
import type { SimProp } from "../engine/types";
import { isKept } from "./world-items";

export type ServerItem = { id: string; sprite: string; x: number; y: number; interaction?: string | null; fiat?: number | null; removed?: boolean };
export type Known = Map<string, string>; // id -> sprite
const base = () => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
const tz = () => -new Date().getTimezoneOffset();

export const toProp = (it: ServerItem): SimProp => ({ id: it.id, kind: "item", sprite: it.sprite, x: it.x, y: it.y, solid: false, ...(it.interaction ? { interaction: it.interaction as SimProp["interaction"] } : {}), ...(it.fiat ? { fiat: it.fiat } : {}) });

/** Apply the server's changes to the floor's props. */
export function applyServer(props: Map<string, SimProp>, known: Known, items: ServerItem[]): void {
  for (const it of items) {
    if (it.removed) { known.delete(it.id); props.delete(it.id); continue; }
    known.set(it.id, it.sprite);
    const p = props.get(it.id);
    if (!p) props.set(it.id, toProp(it));
    else if (p.sprite !== it.sprite) { p.sprite = it.sprite; p.interaction = (it.interaction ?? undefined) as SimProp["interaction"]; }
  }
}
/** What this client changed since the server last spoke: new or changed items, and ones it took away (not cash). */
export function localChanges(props: Map<string, SimProp>, known: Known): { put: ServerItem[]; remove: string[] } {
  const put: ServerItem[] = [], remove: string[] = [];
  const here = new Set<string>();
  for (const p of props.values()) {
    if (!isKept(p)) continue;
    here.add(p.id);
    if (known.get(p.id) !== p.sprite) put.push({ id: p.id, sprite: p.sprite, x: p.x, y: p.y, interaction: p.interaction ?? null, fiat: p.fiat ?? null });
  }
  for (const id of known.keys()) if (!here.has(id) && !id.startsWith("cash-")) remove.push(id);
  return { put, remove };
}

export async function fetchItems(floor: string, since: number): Promise<{ now: number; items: ServerItem[] } | null> {
  try {
    const r = await fetch(`${base()}api/sim/world/${floor.replace(/^floor-/, "")}/items?since=${since}&tz=${tz()}`, { credentials: "include" });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
export async function sendChanges(floor: string, put: ServerItem[], remove: string[]): Promise<boolean> {
  if (!put.length && !remove.length) return true;
  try {
    const r = await fetch(`${base()}api/sim/world/${floor.replace(/^floor-/, "")}/items`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ put, remove }) });
    return r.ok;
  } catch { return false; }
}
/** Pick up dropped cash: resolves to the amount if this player got it first, 0 if someone else did, null when offline. */
export async function claimCash(floor: string, id: string): Promise<number | null> {
  try {
    const r = await fetch(`${base()}api/sim/world/${floor.replace(/^floor-/, "")}/claim`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
    if (!r.ok) return null;
    const j = (await r.json()) as { ok: boolean; fiat: number };
    return j.ok ? j.fiat : 0;
  } catch { return null; }
}
/** Take any shared floor item (a parked scooter, say): true if this player got it first, false if it was gone, null offline. */
export async function claimItem(floor: string, id: string): Promise<boolean | null> {
  try {
    const r = await fetch(`${base()}api/sim/world/${floor.replace(/^floor-/, "")}/claim`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id }) });
    if (!r.ok) return null;
    return ((await r.json()) as { ok: boolean }).ok;
  } catch { return null; }
}

