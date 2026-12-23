/**
 * Firebombs (user, Dec 22: "having protection is important from rival factions, gangs, businesses who would love to
 * firebomb your location"). Your enemies come for your suite: Jiro's family when you are at war with them, the
 * citizens' rough element when they turn on you, a rival business when your House gets big enough to envy, and
 * street gangs when you have a record. A guard on the door (MUSCLE, or the family's man) stops them; without one, a
 * fire takes pieces of your office.
 *
 * Everything is decided by the hour and the player's key, so the same hour gives the same answer on every device.
 */
import { isSafe } from "./safe";
import { catalogItem } from "./build";
export type RaidBy = "family" | "gang" | "rival" | "street" | "suits";
export const RAID_BY: Record<RaidBy, string> = {
  family: "JIRO'S FAMILY",
  gang: "A STREET GANG",
  rival: "A RIVAL BUSINESS",
  street: "SOMEONE WITH A GRUDGE",
  suits: "THE SUITS",
};
/** at most one attempt in this many hours */
export const RAID_GAP_H = 6;
/** fires inside the suite burn this long, then take the piece under them */
export const FIRE_MS = 90_000;
export const RAID_FIRES = 3;
export type RaidInput = { yakuza: number; citizens: number; tier: string; offenses: number; suits?: number };

/** Who would firebomb you, and how likely in any one hour. */
export function raidThreat(i: RaidInput): { by: RaidBy; chance: number } | null {
  const parts: Array<[RaidBy, number]> = [];
  if (i.yakuza <= -30) parts.push(["family", i.yakuza <= -60 ? 0.3 : 0.15]);
  if (i.citizens <= -30) parts.push(["gang", i.citizens <= -60 ? 0.15 : 0.08]);
  if (i.tier === "INFLUENTIAL" || i.tier === "POWERFUL" || i.tier === "A GREAT HOUSE") parts.push(["rival", i.tier === "INFLUENTIAL" ? 0.05 : 0.09]);
  if (i.offenses > 0) parts.push(["street", Math.min(0.12, 0.03 * i.offenses)]);
  // the suits never throw anything: they send lawyers (data/lawsuit.ts)
  if ((i.suits ?? 0) <= -30) parts.push(["suits", (i.suits ?? 0) <= -60 ? 0.2 : 0.1]);
  if (!parts.length) return null;
  parts.sort((a, b) => b[1] - a[1]);
  const chance = Math.min(0.4, parts.reduce((a, [, c]) => a + c, 0));
  return { by: parts[0][0], chance };
}

function hash(s: string): number { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; }
/** Does an attempt come this hour? Same answer everywhere for the same player and hour. */
export function raidThisHour(key: string, hourIndex: number, chance: number): boolean {
  return (hash(`raid:${key}:${hourIndex}`) % 10_000) / 10_000 < chance;
}
/** The minute of the hour it comes at. */
export const raidMinute = (key: string, hourIndex: number) => 5 + (hash(`raidm:${key}:${hourIndex}`) % 50);

/** What burglars can carry off, dearest first. Desks, walls and the safe stay put; a safe in the room means they leave with
 *  one piece instead of two, because the good things are in it (user, Dec 22: "heists"; "safes, locks" as the defense). */
const PORTABLE = ["tv", "stereo", "radio", "fax", "copier", "arcade", "rug", "rugsm", "lamp", "terminal", "termamber", "termcyan", "termatomic", "termblack"];
export function burglaryHaul<T extends { type: string }>(pieces: readonly T[]): T[] {
  const worth = [...pieces].filter((p) => PORTABLE.includes(p.type)).sort((a, b) => (catalogItem(b.type)?.priceFiat ?? 0) - (catalogItem(a.type)?.priceFiat ?? 0));
  return worth.slice(0, pieces.some((p) => isSafe(p.type)) ? 1 : 2);
}
