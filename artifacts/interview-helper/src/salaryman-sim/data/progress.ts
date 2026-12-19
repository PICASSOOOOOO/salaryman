/**
 * Experience, levels and hearts (user, Dec 16).
 * - XP comes from anywhere: playing time, jobs, pay. Each level needs 20% more XP than the last.
 * - Every level adds one heart (5 at level 1).
 * - Artificial hearts (red, user Dec 19): the replicant mechanic (a woman, an important character) packs 10 hearts into
 *   one red heart. Same capacity, a cleaner HUD. The first one is free, a promotional gift: she finds you the first
 *   time you carry ten hearts. After that they list at ƒ80,000, and she gives you a discount by how she feels about
 *   you: ƒ50,000 to a stranger, down to ƒ30,000 to a close friend.
 * - Leveling is hard (user, Dec 19: "players level up too easily"): the first level needs 400 XP and each one 30% more,
 *   so ten hearts (level 6) takes about 3,600 XP; pay gives a quarter of its ƒ as XP, playing 3 XP a minute.
 */
export const BASE_HEARTS = 5;
export const XP_FIRST_LEVEL = 400;
export const ARTIFICIAL_HEART_HEARTS = 10;
export const ARTIFICIAL_HEART_LIST = 80_000;
export const ARTIFICIAL_HEART_MAX = 50_000, ARTIFICIAL_HEART_MIN = 30_000;
/** her price: ƒ50,000 at a neutral or worse footing, falling to ƒ30,000 as she warms to you (disposition 60+) */
export const heartPrice = (disp: number) => Math.round((ARTIFICIAL_HEART_MAX - (ARTIFICIAL_HEART_MAX - ARTIFICIAL_HEART_MIN) * Math.max(0, Math.min(1, disp / 60))) / 500) * 500;
/** XP per ƒ of pay (a quarter) */
export const XP_PER_FIAT = 0.25;
export const FREE_HEART_LEVEL = 1; // she comes the first time you carry ten hearts, whatever the level
/** XP for playing: per real minute you are moving about. */
export const XP_PER_ACTIVE_MINUTE = 3;

/** XP needed to go from `level` to the next one. */
export const xpToNext = (level: number) => Math.round(XP_FIRST_LEVEL * Math.pow(1.3, Math.max(0, level - 1)));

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

/** What the HUD draws: red artificial hearts first (each worth 10; kept as `blue` for old saves), then the regular ones. */
export function heartRow(level: number, artificial: number): { blue: number; red: number } {
  const total = heartsFor(level);
  const blue = Math.max(0, Math.min(artificial, Math.floor(total / ARTIFICIAL_HEART_HEARTS)));
  return { blue, red: total - blue * ARTIFICIAL_HEART_HEARTS };
}

/** Whether ten more regular hearts can be packed into another artificial one. */
export const canConvert = (level: number, artificial: number) => heartRow(level, artificial).red >= ARTIFICIAL_HEART_HEARTS;
