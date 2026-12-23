/**
 * The office SAFE holds ƒ, and a crew may come for it (user, Dec 22: "stolen IP, heists, anything to get rich"; "safes, locks"
 * as the defense). Part of OFFICE POLITICS. What is in the safe is off your person (pickpockets and thieves can't lift it, you
 * don't drop it) and out of Banco Ombra's reach; the price is that enemies know where it is. Each suite's safe is its own.
 */
export const SAFES_KEY = "salaryman.sim.safes";
/** Three sizes (user, Dec 23): what each holds, how long the drill takes, and the share an unwatched crew leaves with (percent). */
export const SAFE_SIZES = {
  safesm: { label: "SMALL SAFE", cap: 10_000, drillMs: 15_000, loot: [75, 100] },
  safe: { label: "SAFE", cap: 100_000, drillMs: 45_000, loot: [40, 70] },
  safebig: { label: "BIG SAFE", cap: 500_000, drillMs: 120_000, loot: [15, 35] },
} as const;
export type SafeType = keyof typeof SAFE_SIZES;
export const isSafe = (type: string): type is SafeType => type in SAFE_SIZES;
/** The best safe standing: the money is in that one, and that is the one they drill. */
export function bestSafe<T extends { type: string }>(pieces: readonly T[]): (T & { type: SafeType }) | undefined {
  return pieces.filter((p): p is T & { type: SafeType } => isSafe(p.type)).sort((a, b) => SAFE_SIZES[b.type].cap - SAFE_SIZES[a.type].cap)[0];
}
/** All the safes in a suite add up. */
export const safeCap = (pieces: readonly { type: string }[]): number => pieces.reduce((a, p) => a + (isSafe(p.type) ? SAFE_SIZES[p.type].cap : 0), 0);
/** Nobody drills a safe for less than this. */
export const HEIST_MIN = 2_000;
export type Safes = Record<string, number>;
export function loadSafes(): Safes {
  try { const v = JSON.parse(localStorage.getItem(SAFES_KEY) ?? "{}") as Safes; return Object.fromEntries(Object.entries(v ?? {}).filter(([, n]) => Number.isFinite(n) && n > 0)); } catch { return {}; }
}
export function saveSafes(s: Safes): void { try { localStorage.setItem(SAFES_KEY, JSON.stringify(s)); } catch { /* blocked */ } }
/** What can move: never more than you carry or the safe has room for (in), or than it holds (out). */
export const canStore = (want: number, cash: number, held: number, cap: number): number => Math.max(0, Math.floor(Math.min(want, cash, cap - held)));
export const canTake = (want: number, held: number): number => Math.max(0, Math.floor(Math.min(want, held)));
function hash(s: string): number { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; }
/** Do this hour's raiders want the safe rather than a fire? Two in three do once it's worth the drill; the same on every device. */
export const wantsSafe = (slotId: string, hour: number, held: number): boolean => held >= HEIST_MIN && hash(`heist:${slotId}:${hour}`) % 3 !== 0;
/** What an unwatched crew gets away with, by the size of the safe. */
export const heistLoot = (slotId: string, hour: number, held: number, size: SafeType = "safe"): number => {
  const [lo, hi] = SAFE_SIZES[size].loot;
  return Math.floor((held * (lo + (hash(`loot:${slotId}:${hour}`) % (hi - lo + 1)))) / 100);
};
