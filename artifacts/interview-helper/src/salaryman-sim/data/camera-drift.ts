/**
 * [FULL] The slow glide of a scene (user, Dec 22: "more subtle, like a space movie camera movement angle; slow and
 * steady; similar but different"). The view stays the player's own overhead view: during a fight or a conversation it
 * only floats, a few degrees round and a touch lower, creeping closer. Every scene glides the same way on a different path.
 */
export type Drift = { yaw: number; tilt: number; push: number; roll: number };

/** The most the view ever turns from the player's own, in radians (3 degrees). */
export const MAX_TURN = (3 * Math.PI) / 180;

const SHOTS = [
  { side: 1, turn: 1, tilt: 0.05, period: 120 },
  { side: -1, turn: 0.8, tilt: 0.03, period: 140 },
  { side: 1, turn: 0.65, tilt: 0.06, period: 150 },
  { side: -1, turn: 1, tilt: 0.04, period: 130 },
];

/** Where the glide is `t` seconds into scene number `scene`; it starts from rest at the player's own view. */
export function cameraDrift(t: number, scene: number): Drift {
  const s = SHOTS[((scene % SHOTS.length) + SHOTS.length) % SHOTS.length];
  const w = (Math.PI * 2 * Math.max(0, t)) / s.period;
  const ease = 1 - Math.exp(-Math.max(0, t) / 12); // no jolt as it sets off
  const turn = Math.sin(w) * ease;
  return {
    yaw: s.side * s.turn * MAX_TURN * turn,
    tilt: s.tilt * (0.5 - 0.5 * Math.cos(w)) * ease,
    push: 0.1 * (1 - Math.exp(-Math.max(0, t) / 40)),
    roll: s.side * 0.006 * turn, // the horizon leans under a degree, like a ship under way
  };
}
