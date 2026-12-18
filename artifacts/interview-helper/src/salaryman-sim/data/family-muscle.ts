/**
 * The family works for you (user, Dec 18: "yes"). First role: a BODYGUARD from the lieutenant's table on floor 09.
 * The family only lends a man to people it counts as ASSOCIATES or better (yakuza standing 35+). He follows you on
 * every floor, steps in when anyone turns on you, and is paid a daily fee from the bank, then cash; miss a day and he
 * goes back to the table. Door guards and collectors for player debts come next.
 */
export const BODYGUARD_ID = "yakuza-bodyguard";
export const BODYGUARD_FEE = 1_500;
export const BODYGUARD_MIN_STANDING = 35;
export const BODYGUARD_HP = 24;
export const DAY_MS = 864e5;
const KEY = "salaryman.sim.bodyguard";
export type Bodyguard = { hiredAt: number; paidThrough: number };

export function loadBodyguard(): Bodyguard | null {
  try { const o = JSON.parse(localStorage.getItem(KEY) ?? "null") as Bodyguard | null; return o && typeof o.paidThrough === "number" ? o : null; } catch { return null; }
}
export function saveBodyguard(b: Bodyguard | null): void {
  try { if (b) localStorage.setItem(KEY, JSON.stringify(b)); else localStorage.removeItem(KEY); } catch { /* private mode */ }
}
/** Can the family lend you a man? */
export const canHireMuscle = (yakuza: number) => yakuza >= BODYGUARD_MIN_STANDING;
/** Days due now (0 while paid up). */
export const daysDue = (b: Bodyguard, now: number) => (now < b.paidThrough ? 0 : 1 + Math.floor((now - b.paidThrough) / DAY_MS));
/** Where he stands: a step behind you, on the side away from the way you face. */
export function heelSpot(me: { x: number; y: number; facing: "n" | "s" | "e" | "w" }): { x: number; y: number } {
  const back = { n: [0, 1], s: [0, -1], e: [-1, 0], w: [1, 0] }[me.facing];
  return { x: me.x + back[0] * 2 + (back[1] ? 1 : 0), y: me.y + back[1] * 2 + (back[0] ? 1 : 0) };
}
export const MUSCLE_LINES = ["I'm behind you.", "Walk. I'll watch.", "Nobody touches you on my watch.", "Quiet floor today."];
