/**
 * Experience, levels and hearts (user, Dec 16).
 * - XP comes from anywhere: playing time, jobs, pay. Each level needs 20% more XP than the last.
 * - Every level adds one heart (5 at level 1).
 * - Artificial hearts (blue): a replicant mechanic packs 10 hearts into one. Same capacity, a cleaner HUD, and they
 *   cost ƒ100,000 each. At level 7 a stranger offers one free, once, to advertise the shop (too many hearts fog the HUD).
 */
export const BASE_HEARTS = 5;
export const XP_FIRST_LEVEL = 100;
export const ARTIFICIAL_HEART_HEARTS = 10;
export const ARTIFICIAL_HEART_FIAT = 100_000;
export const FREE_HEART_LEVEL = 7;
/** XP for playing: per real minute you are moving about. */
export const XP_PER_ACTIVE_MINUTE = 5;

/** XP needed to go from `level` to the next one. */
export const xpToNext = (level: number) => Math.round(XP_FIRST_LEVEL * Math.pow(1.2, Math.max(0, level - 1)));

/** The level a total XP reaches, with progress into the current level. */
export function levelFromXp(xp: number): { level: number; into: number; need: number } {
  let level = 1, left = Math.max(0, Math.floor(xp));
  while (left >= xpToNext(level) && level < 200) { left -= xpToNext(level); level++; }
  return { level, into: left, need: xpToNext(level) };
}

/** Hearts a level gives (one per level). */
export const heartsFor = (level: number) => BASE_HEARTS + Math.max(0, level - 1);
/** Stamina capacity in quarter hearts. Artificial hearts only repackage hearts, so the capacity is the same. */
export const capacityQuarters = (level: number) => heartsFor(level) * 4;

/** What the HUD draws: blue artificial hearts first (each worth 10), then the regular ones left over. */
export function heartRow(level: number, artificial: number): { blue: number; red: number } {
  const total = heartsFor(level);
  const blue = Math.max(0, Math.min(artificial, Math.floor(total / ARTIFICIAL_HEART_HEARTS)));
  return { blue, red: total - blue * ARTIFICIAL_HEART_HEARTS };
}

/** Whether ten more regular hearts can be packed into another artificial one. */
export const canConvert = (level: number, artificial: number) => heartRow(level, artificial).red >= ARTIFICIAL_HEART_HEARTS;
