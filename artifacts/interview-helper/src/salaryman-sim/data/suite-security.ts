/**
 * Suite security (user, Dec 22: "the secretary still manages those guests and if the suite hires security they take
 * action against any threats or theft; violence and action still can take place"; "there needs to be a security firm
 * that hires out security; the mob can also do this job for you too").
 *
 * A guard hired from MUSCLE, the security firm, stands just inside your suite door, day and night.
 * Thieves and anyone squaring up to you near the door are turned away; anyone who comes inside the suite to make
 * trouble is put down. Booked through your front desk, paid by the day from the bank, then cash. The family's man on
 * your door (family-muscle.ts) is the other way to the same job.
 */
export const SECURITY_FIRM = "MUSCLE"; // the security firm (user, Dec 22: "call it muscle")
export const SUITE_GUARD_ID = "guard-suite";
export const SUITE_GUARD_FEE = 900;
export const SUITE_GUARD_HP = 22;
/** how far from the door the guard watches (tiles) */
export const GUARD_WATCH = 7;
const KEY = "salaryman.sim.suiteGuard";
export type SuiteGuard = { slotId: string; hiredAt: number; paidThrough: number };

export function loadSuiteGuard(): SuiteGuard | null {
  try { const o = JSON.parse(localStorage.getItem(KEY) ?? "null") as SuiteGuard | null; return o && typeof o.paidThrough === "number" && typeof o.slotId === "string" ? o : null; } catch { return null; }
}
export function saveSuiteGuard(g: SuiteGuard | null): void {
  try { if (g) localStorage.setItem(KEY, JSON.stringify(g)); else localStorage.removeItem(KEY); } catch { /* private mode */ }
}
/** Trouble the guard answers: thieves, and anyone turning on you. */
export const isThreat = (e: { lifeSig?: string; hostileTo?: string }, playerId: string) =>
  e.hostileTo === playerId || e.lifeSig === "camp:thief" || e.lifeSig === "jobless:crook" || !!e.lifeSig?.startsWith("raid:");
/** Inside the suite the guard fights; near the door he turns them away. */
export function guardAnswer(inside: boolean, hostile: boolean, raider = false): "fight" | "turn" {
  return inside || hostile || raider ? "fight" : "turn";
}
export const SUITE_GUARD_LINES = ["All quiet.", "Door's covered.", "Nobody gets past me.", "I've got the door. You work."];
