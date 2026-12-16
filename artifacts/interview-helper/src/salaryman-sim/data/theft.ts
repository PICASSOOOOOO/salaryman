/**
 * Wallet lifting (user, Dec 16 rules, the thief's side first): the loiterer among the out of work lifts cash from a
 * player who brushes past. A small take, at most once an hour. If security is within sight (25 tiles) they see it,
 * stop him and hand the money back. Otherwise you may or may not notice; either way you can tell security within
 * the hour ("Someone lifted my wallet.") and, if the thief is still in the lobby, they find him and return it.
 */
export const LIFT_COOLDOWN_MS = 60 * 60 * 1000;
export const LIFT_REACH = 1.5;
export const SECURITY_SIGHT = 25;
export const REPORT_WINDOW_MS = 60 * 60 * 1000;
const KEY = "salaryman.sim.theft";

export type Theft = { at: number; amount: number; thiefId: string; thiefName: string; settled: boolean };

/** About 8% of carried cash, at least ƒ5, never more than ƒ200. */
export const liftAmount = (cash: number) => Math.min(200, Math.max(5, Math.floor(cash * 0.08)));
/** Whether you feel it go: half the time, better with a sharper eye (stealth works both ways). */
export const noticeChance = (stealth = 0) => Math.min(0.9, 0.5 + stealth * 0.05);

export function loadTheft(): Theft | null {
  try { const raw = localStorage.getItem(KEY); return raw ? (JSON.parse(raw) as Theft) : null; } catch { return null; }
}
export function saveTheft(t: Theft | null): void {
  try { if (t) localStorage.setItem(KEY, JSON.stringify(t)); else localStorage.removeItem(KEY); } catch { /* storage may be off */ }
}
export const canLift = (last: Theft | null, now: number) => !last || now - last.at >= LIFT_COOLDOWN_MS;

/** What security says when you report it, and whether you get the money back. */
export function reportOutcome(t: Theft | null, now: number, thiefStillHere: boolean): { line: string; refund: number } {
  if (!t || t.settled || now - t.at > REPORT_WINDOW_MS) return { line: "Nothing on the cameras for you in the last hour. Keep your wallet in the bank; cash walks.", refund: 0 };
  if (!thiefStillHere) return { line: `ƒ${t.amount}, near the lounges. That sounds like ${t.thiefName}, but he has gone up already. We will be waiting when he is back.`, refund: 0 };
  return { line: `${t.thiefName}. Again. Give me a minute.\n…\nHere: ƒ${t.amount}, all of it. He is off the floor for the day.`, refund: t.amount };
}
