/**
 * NPCs look after their own (user, Dec 22, the Defilade clip: "you order, they decide"; "when a man goes down, they
 * pull him in"; "we need our NPC AI to be this intelligent"). When someone is knocked down, the person who cares most
 * and is close enough (family, then a friend, then a coworker from the same unit, then security) drops what they are
 * doing, hurries over, kneels and gets them back on their feet. Nobody does it in the middle of a fight.
 */
export type Who = { id: string; x: number; y: number; busy: boolean; security?: boolean };
export type Bond = "family" | "friend" | "coworker" | "security" | null;
export const RESCUE_REACH = 14;
export const RESCUE_KNEEL_MS = 4000;
const RANK: Record<Exclude<Bond, null>, number> = { family: 0, friend: 1, coworker: 2, security: 3 };

/** The best rescuer for a downed person, or null. `bond(a, b)` says how a feels about b. */
export function pickRescuer(down: { id: string; x: number; y: number }, others: readonly Who[], bond: (a: string, b: string) => Bond): { id: string; bond: Exclude<Bond, null> } | null {
  let best: { id: string; bond: Exclude<Bond, null>; score: number } | null = null;
  for (const o of others) {
    if (o.id === down.id || o.busy) continue;
    const d = Math.max(Math.abs(o.x - down.x), Math.abs(o.y - down.y));
    if (d > RESCUE_REACH) continue;
    const b = bond(o.id, down.id) ?? (o.security ? "security" : null);
    if (!b) continue;
    const score = RANK[b] * 100 + d;
    if (!best || score < best.score) best = { id: o.id, bond: b, score };
  }
  return best ? { id: best.id, bond: best.bond } : null;
}

export const RESCUE_LINES: Record<Exclude<Bond, null>, [string, string]> = {
  family: ["Hold on, I've got you!", "Thank you. I knew you'd come."],
  friend: ["Hey! Hey, stay with me.", "Owe you one."],
  coworker: ["Up you get. Easy.", "Thanks. Let's get back to it."],
  security: ["Security. Can you stand?", "Thanks, officer."],
};
