// Timed tower events (Star Citizen in mind, docs/superpowers/specs/2026-12-20-star-citizen-systems.md): every three
// hours of the real clock the tower may hold one short event, the same for every player (seeded by the day and the
// block). Working names, renamable.
import { brandOf } from "./brands";

export type TowerEvent = { kind: "happy" | "sale" | "rush"; title: string; shop?: string; off?: number; boost?: number; start: number; end: number };

const FOOD = ["Cafe", "Restaurant", "Fish", "Tea", "Corner Store"];
const GOODS = ["Electronics", "Furniture", "Tools", "Record", "Book", "Shoes", "Formal Clothing", "Lighting", "Rug", "Industrial"];
const BLOCK = 3 * 3_600_000;
const hash = (n: number) => { let h = n | 0; h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); h = Math.imul(h ^ (h >>> 16), 0x45d9f3b); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** The event planned for the three-hour block that holds `now` (local clock), or null for a quiet block. */
export function eventFor(now: number): TowerEvent | null {
  const local = now - new Date(now).getTimezoneOffset() * 60_000;
  const block = Math.floor(local / BLOCK);
  const r = hash(block * 7919 + 13);
  if (r < 0.25) return null; // a quarter of blocks are quiet
  const blockStart = block * BLOCK + (now - local);
  const start = blockStart + Math.floor(hash(block + 101) * 90) * 60_000;
  const pick = <T,>(xs: T[]) => xs[Math.floor(hash(block + 202) * xs.length)];
  if (r < 0.55) { const shop = pick(FOOD); return { kind: "happy", title: `HAPPY HOUR · ${brandOf(shop).name} · 25% OFF`, shop, off: 0.25, start, end: start + 60 * 60_000 }; }
  if (r < 0.85) { const shop = pick(GOODS); return { kind: "sale", title: `FLASH SALE · ${brandOf(shop).name} · 20% OFF`, shop, off: 0.2, start, end: start + 45 * 60_000 }; }
  return { kind: "rush", title: "DOCK RUSH · B1 · CRATES PAY DOUBLE", boost: 2, start, end: start + 60 * 60_000 };
}
/** The event running right now, if any. */
export function eventNow(now = Date.now()): TowerEvent | null { const e = eventFor(now); return e && now >= e.start && now < e.end ? e : null; }
/** What a shop's prices are multiplied by right now. */
export const eventPrice = (shop: string, now = Date.now()) => { const e = eventNow(now); return e?.shop === shop && e.off ? 1 - e.off : 1; };
/** What a delivered crate's pay is multiplied by right now. */
export const haulBoost = (now = Date.now()) => eventNow(now)?.boost ?? 1;
/** The next event still to start today (for TOWER NEWS). */
export function nextEvent(now = Date.now()): TowerEvent | null {
  for (let i = 0; i < 8; i++) { const e = eventFor(now + i * BLOCK); if (e && e.start > now) return e; }
  return null;
}
