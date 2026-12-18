/**
 * Heart points: every heart holds 1,000 points (stamina is stored in quarter hearts, 250 points each). What you eat
 * and drink does not refill you at once: it regenerates over time. Water: 12 points a second for 30 seconds.
 */
export const POINTS_PER_HEART = 1000;
export const POINTS_PER_QUARTER = 250;
export type Regen = { label: string; pointsPerSec: number; seconds: number };

export const CONSUMABLE_REGEN: Record<string, Regen> = {
  "WATER BOTTLE": { label: "WATER", pointsPerSec: 12, seconds: 30 },
  "SIP": { label: "A SIP OF WATER", pointsPerSec: 6, seconds: 20 },
  TEA: { label: "HOT TEA", pointsPerSec: 8, seconds: 40 },
  SNACK: { label: "SNACK", pointsPerSec: 10, seconds: 45 },
  ELECTROLYTES: { label: "ELECTROLYTES", pointsPerSec: 20, seconds: 50 },
  "STAMINA TABS": { label: "STAMINA TABS", pointsPerSec: 25, seconds: 80 },
  SOUP: { label: "SOUP", pointsPerSec: 15, seconds: 40 },
  MEAL: { label: "A MEAL", pointsPerSec: 20, seconds: 60 },
  JUICE: { label: "JUICE", pointsPerSec: 14, seconds: 35 },
  // water grades (data/water.ts)
  SPRING: { label: "SPRING WATER", pointsPerSec: 16, seconds: 35 },
  PURIFIED: { label: "PURIFIED WATER", pointsPerSec: 14, seconds: 30 },
  DIRTY: { label: "DIRTY WATER", pointsPerSec: 8, seconds: 20 },
  IRRADIATED: { label: "IRRADIATED WATER", pointsPerSec: 10, seconds: 20 },
  SODA: { label: "SODA", pointsPerSec: 8, seconds: 20 },
  BEER: { label: "BEER", pointsPerSec: 10, seconds: 30 },
  WHISKEY: { label: "WHISKEY", pointsPerSec: 5, seconds: 60 },
  CALM: { label: "CALM TEA", pointsPerSec: 6, seconds: 90 },
  COFFEE: { label: "COFFEE", pointsPerSec: 6, seconds: 30 },
  ESPRESSO: { label: "ESPRESSO", pointsPerSec: 4, seconds: 20 },
};

/** Speed perks: drinks that put a spring in your step. Walk-time multiplier (lower is faster) and minutes. */
export const RUSH: Record<string, { pace: number; minutes: number }> = {
  SODA: { pace: 0.8, minutes: 5 },
  BEER: { pace: 0.85, minutes: 5 },
  COFFEE: { pace: 0.75, minutes: 10 },
  ESPRESSO: { pace: 0.65, minutes: 8 },
};

/** Total points a regen gives if it runs its full time. */
export const regenTotal = (r: Regen) => r.pointsPerSec * r.seconds;
/** Quarter hearts to add for `ms` of a set of active regens. */
export function regenQuarters(active: ReadonlyArray<{ pointsPerSec: number }>, ms: number): number {
  return active.reduce((s, r) => s + r.pointsPerSec, 0) * (ms / 1000) / POINTS_PER_QUARTER;
}
/** Heart points from quarters, for display ("3,412 / 5,000"). */
export const heartPoints = (quarters: number) => Math.round(quarters * POINTS_PER_QUARTER);
