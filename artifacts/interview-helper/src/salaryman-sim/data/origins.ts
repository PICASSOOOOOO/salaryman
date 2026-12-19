/**
 * Who you are when you walk in: a body (SALARYMAN, SALARYWOMAN or REPLICANT) and a faction
 * (OUTLANDER, SUIT or CITIZEN). The faction gives a backstory, a skill bonus and a penalty, and decides
 * how people treat you. A replicant is rare in the building and meets prejudice; intrinsic power is
 * replicant-only (see the game notes). The faction names are as the user gave them.
 */
import { PLAYER_START_STATS, type StatKey, type Stats } from "./stats";

export type Body = "man" | "woman" | "replicant";
export type Faction = "outlander" | "suit" | "citizen";
export type Origin = { body: Body; faction: Faction };

export const BODIES: Record<Body, { name: string; identity: "boy" | "girl"; look: string; line: string; plus: Partial<Stats>; minus: Partial<Stats>; note?: string }> = {
  man: { name: "SALARYMAN", identity: "boy", look: "boy", line: "Suit, trousers, tie.", plus: {}, minus: {} },
  woman: { name: "SALARYWOMAN", identity: "girl", look: "girl", line: "Suit, skirt, purse.", plus: {}, minus: {} },
  // more human than human (user, Dec 17): the strongest body in the tower, and it shows
  replicant: { name: "REPLICANT", identity: "boy", look: "replicant", line: "Made, not born.", plus: { defense: 2, tech: 1, energy: 2, attack: 1 }, minus: {}, note: "PEOPLE KEEP THEIR DISTANCE" },
};

export const FACTIONS: Record<Faction, { name: string; backstory: string; plus: Partial<Stats>; minus: Partial<Stats>; advantage: string; disadvantage: string }> = {
  outlander: {
    name: "OUTLANDER",
    backstory: "You came in from the dead zones with one bag. Nobody here vouches for you.",
    plus: { stealth: 2, defense: 1 }, minus: { tech: 1 },
    advantage: "HARD TO NOTICE, HARD TO HURT", disadvantage: "SECURITY WATCHES YOU",
  },
  suit: {
    name: "SUIT",
    backstory: "The company trained you and placed you. Doors open, and people expect results.",
    plus: { brains: 1, tech: 1 }, minus: { energy: 1 },
    advantage: "STAFF AND SHOPS DEFER TO YOU", disadvantage: "CITIZENS AND OUTLANDERS RESENT YOU",
  },
  citizen: {
    name: "CITIZEN",
    backstory: "Born in the tower. Everyone knows someone who knows your family.",
    plus: { energy: 1, defense: 1 }, minus: { stealth: 1 },
    advantage: "NEIGHBOURS TALK AND TIPS COME EASY", disadvantage: "YOUR FACE IS KNOWN, SO IS YOUR DEBT",
  },
};

/**
 * How fast the body tires (user, Dec 17: "suits lose stamina easiest, citizens next, outlanders second last, then
 * replicants"): a multiplier on every stamina cost (walking and work, stairs, swings, guarding, dodging).
 * A replicant body tires least whatever its faction.
 */
export const STAMINA_COST: Record<Faction, number> = { suit: 1.3, citizen: 1.0, outlander: 0.8 };
export const REPLICANT_STAMINA_COST = 0.55;
/** every body tires 20% slower than first set (user, Dec 19: "slow exhaustion by 20%") */
export const EXHAUSTION_SLOW = 0.8;
export const staminaCost = (o: Origin) => (o.body === "replicant" ? REPLICANT_STAMINA_COST : STAMINA_COST[o.faction]) * EXHAUSTION_SLOW;

export const DEFAULT_ORIGIN: Origin = { body: "man", faction: "citizen" };

const clamp = (n: number) => Math.max(0, Math.min(6, n));
export function startStats(o: Origin): Stats {
  const s: Stats = { ...PLAYER_START_STATS };
  for (const src of [BODIES[o.body], FACTIONS[o.faction]]) {
    for (const k of Object.keys(src.plus) as StatKey[]) s[k] = clamp(s[k] + (src.plus[k] ?? 0));
    for (const k of Object.keys(src.minus) as StatKey[]) s[k] = clamp(s[k] - (src.minus[k] ?? 0));
  }
  return s;
}

/** How a person behind a counter opens with you. It changes with your faction and body, never the prices. */
export function manner(o: Origin): string {
  if (o.body === "replicant") return "I can serve you. Be quick.";
  switch (o.faction) {
    case "suit": return "Good to see you.";
    case "outlander": return "Keep your hands where I can see them.";
    default: return "Welcome.";
  }
}

export const isBody = (v: unknown): v is Body => v === "man" || v === "woman" || v === "replicant";
export const isFaction = (v: unknown): v is Faction => v === "outlander" || v === "suit" || v === "citizen";
export function parseOrigin(v: unknown): Origin | null {
  const o = v as { body?: unknown; faction?: unknown } | null;
  return o && isBody(o.body) && isFaction(o.faction) ? { body: o.body, faction: o.faction } : null;
}
