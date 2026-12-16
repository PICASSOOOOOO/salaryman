/** Smallest signed turn between two angles, in radians (-PI..PI). */
export function angleDelta(from: number, to: number): number {
  let d = to - from;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/** Twisting two fingers turns the view one step each time the twist passes this angle. */
export const TWIST_STEP = (40 * Math.PI) / 180;

/** Add a new twist delta to what is stored. Returns the remaining twist and a turn step (-1, 0 or 1). */
export function twistStep(acc: number, delta: number): { acc: number; turn: -1 | 0 | 1 } {
  const total = acc + delta;
  if (total >= TWIST_STEP) return { acc: 0, turn: 1 };
  if (total <= -TWIST_STEP) return { acc: 0, turn: -1 };
  return { acc: total, turn: 0 };
}
