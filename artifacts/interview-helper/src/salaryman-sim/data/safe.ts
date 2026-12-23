/**
 * The office SAFE holds ƒ, and a crew may come for it (user, Dec 22: "stolen IP, heists, anything to get rich"; "safes, locks"
 * as the defense). Part of OFFICE POLITICS. What is in the safe is off your person (pickpockets and thieves can't lift it, you
 * don't drop it) and out of Banco Ombra's reach; the price is that enemies know where it is. Each suite's safe is its own.
 */
export const SAFES_KEY = "salaryman.sim.safes";
export const SAFE_CAP = 100_000;
/** Nobody drills a safe for less than this. */
export const HEIST_MIN = 2_000;
/** How long the drill takes, on the spot. */
export const DRILL_MS = 45_000;
export type Safes = Record<string, number>;
export function loadSafes(): Safes {
  try { const v = JSON.parse(localStorage.getItem(SAFES_KEY) ?? "{}") as Safes; return Object.fromEntries(Object.entries(v ?? {}).filter(([, n]) => Number.isFinite(n) && n > 0)); } catch { return {}; }
}
export function saveSafes(s: Safes): void { try { localStorage.setItem(SAFES_KEY, JSON.stringify(s)); } catch { /* blocked */ } }
/** What can move: never more than you carry or the safe has room for (in), or than it holds (out). */
export const canStore = (want: number, cash: number, held: number): number => Math.max(0, Math.floor(Math.min(want, cash, SAFE_CAP - held)));
export const canTake = (want: number, held: number): number => Math.max(0, Math.floor(Math.min(want, held)));
function hash(s: string): number { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; }
/** Do this hour's raiders want the safe rather than a fire? Two in three do once it's worth the drill; the same on every device. */
export const wantsSafe = (slotId: string, hour: number, held: number): boolean => held >= HEIST_MIN && hash(`heist:${slotId}:${hour}`) % 3 !== 0;
/** What an unwatched crew gets away with: 40 to 70 in the hundred. They leave the coins and run. */
export const heistLoot = (slotId: string, hour: number, held: number): number => Math.floor((held * (40 + (hash(`loot:${slotId}:${hour}`) % 31))) / 100);
