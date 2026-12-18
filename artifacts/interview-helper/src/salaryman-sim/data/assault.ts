// Player violence against ordinary people (user, Dec 19: "yes, with heavy cost"). Allowed, never cheap: you must mean it
// (a second strike within a few seconds), security fines and records it, the victim's crew, family and friends nearby
// step in, the citizens turn on you, and the deed spreads like any other.
import { ROSTER } from "./roster";
import { tieBetween } from "./social";

/** A first swing at someone outside an encounter only warns; a second within this long attacks. */
export const ASSAULT_CONFIRM_MS = 3000;
/** How far the victim's people come running from. */
export const DEFEND_RANGE = 10;
/** At most this many step in. */
export const MAX_DEFENDERS = 3;

/** Security's fine for an attack it saw: ƒ1,500, then ƒ1,000 more each time, up to ƒ6,000 (involuntary). */
export const assaultFine = (offenses: number): number => Math.min(6000, 1500 + 1000 * Math.max(0, offenses - 1));

/** Standing an attack costs; a killing costs far more. */
export const ASSAULT_STANDING = { citizens: -8, suits: -3 } as const;
export const KILL_STANDING = { citizens: -30, suits: -10 } as const;

const BY_ID = new Map(ROSTER.map((p) => [p.id, p]));

/** Does `who` stand by `victim`? Same unit, family or friend. */
export function standsBy(who: string, victim: string): boolean {
  if (who === victim) return false;
  const a = BY_ID.get(who), v = BY_ID.get(victim);
  if (a && v && a.unitId === v.unitId) return true;
  const t = tieBetween(who, victim);
  return t === "family" || t === "friend";
}

type Body = { id: string; x: number; y: number; down?: boolean; dead?: boolean };

/** The victim's people near the fight, nearest first: roster ids. */
export function defenders(victim: string, bodies: readonly Body[], x: number, y: number, range = DEFEND_RANGE, max = MAX_DEFENDERS): string[] {
  return bodies
    .filter((b) => !b.down && !b.dead && standsBy(b.id, victim) && Math.max(Math.abs(b.x - x), Math.abs(b.y - y)) <= range)
    .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))
    .slice(0, max)
    .map((b) => b.id);
}

export const DEFEND_LINES = ["Get off them!", "Hey! Back off!", "Not on my watch.", "You picked the wrong one."];
