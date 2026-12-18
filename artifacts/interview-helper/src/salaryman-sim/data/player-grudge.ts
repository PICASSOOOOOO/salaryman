// People you have wronged hold it against you (user, Dec 19: consequences; NPCs remember and treat you differently).
// Someone who has turned COLD or HOSTILE toward you (from your deeds, your words, a fight) says so when you pass, at
// most once an hour, and the angriest, by their temperament, may square up and open a STANDOFF. A friend of theirs
// nearby can talk them down. Pure choices here; the widget does the speaking.
const hashSeed = (k: string) => { let h = 2166136261; for (let i = 0; i < k.length; i++) h = Math.imul(h ^ k.charCodeAt(i), 16777619); return h >>> 0; };

export const GRUDGE_GAP_MS = 60 * 60_000;
const COLD = ["Keep walking.", "I know who you are.", "You've got a nerve, coming round here.", "Don't."];
const HOSTILE = ["You think people forget?", "Not another step.", "After what you did? Here?", "I've been waiting for you."];
const CALM = ["Leave it. Not worth it.", "Walk away. Come on.", "Not here, not now."];
const pick = (pool: string[], seed: string) => pool[hashSeed(seed) % pool.length];

export type GrudgeMove = { line: string; squareUp: boolean };

/** What someone who dislikes you does as you pass this hour; null when they let it go. */
export function grudgeMove(personId: string, disp: number, violence: number, hourSlot: number, lookout: boolean): GrudgeMove | null {
  if (disp > -15) return null;
  const seed = `${personId}:${hourSlot}`;
  const line = pick(disp <= -50 ? HOSTILE : COLD, seed);
  // only the hostile ever square up, and rarely: their violence, halved if a friend is there to calm them
  const r = (hashSeed(`${seed}:up`) % 1000) / 1000;
  const squareUp = disp <= -50 && r < violence * 0.5 * (lookout ? 0.5 : 1);
  return { line, squareUp };
}
export const calmLine = (seed: string) => pick(CALM, seed);
