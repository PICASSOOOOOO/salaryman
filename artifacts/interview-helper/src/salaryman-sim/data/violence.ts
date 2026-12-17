/**
 * How violent someone is (user, Dec 17: "some encounters can begin with violence, depending on how violent the
 * personality is"; "we want violence to be special"). Most people square up and talk first; a few, by their trade
 * and temperament, swing without a word: an AMBUSH. Kept low so a fight stays rare and means something.
 */
import type { Personality } from "./roster";

const ROLE: Record<string, number> = { enforcer: 0.3, guard: 0.35, lieutenant: 0.1, collector: 0.15, security: 0.1, thief: 0.25 };
const TEMPER: Record<Personality["temper"], number> = { stern: 0.15, brisk: 0.05, dry: 0, anxious: 0.03, calm: -0.05, warm: -0.06 };
const TRAIT: Record<string, number> = { reckless: 0.15, competitive: 0.08, blunt: 0.05, suspicious: 0.05, stubborn: 0.04, kind: -0.1, patient: -0.1, shy: -0.05, generous: -0.05 };

/** 0 (never strikes first) to 0.7 (usually does). */
export function violenceOf(p: { role?: string; personality?: Personality; disp?: number }): number {
  let v = ROLE[p.role ?? ""] ?? 0.05;
  if (p.personality) {
    v += TEMPER[p.personality.temper] ?? 0;
    for (const t of p.personality.traits) v += TRAIT[t] ?? 0;
  }
  if ((p.disp ?? 0) <= -50) v += 0.1; // they already hate you
  return Math.max(0, Math.min(0.7, v));
}
