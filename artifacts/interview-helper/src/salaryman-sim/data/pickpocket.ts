// The player picking pockets (user, Dec 16 rules). Low reward at low skill; you are only in trouble if the victim
// notices AND someone saw it AND that witness walks all the way to security. Even then you can talk your way out.
export const WITNESS_SIGHT = 8;           // tiles: who can see your hand in a pocket
export const REACH = 1.6;                  // tiles: close enough to try
export const REPORT_REACH = 2;             // a witness this close to a guard tells them
export const SPEAKING_FOLDER = "Media & entertainment"; // stand-in for the public speaking branch (no such branch yet)
export const POCKET_KEY = "salaryman.sim.pickpocket";

// what someone carries, steady per person
export function carried(id: string): number {
  let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 5 + (h % 56); // ƒ5 to ƒ60
}
// what your hands get out of it: a fifth at zero skill, all of it at hands 10
export const takeOf = (cash: number, hands: number) => Math.max(1, Math.floor(cash * Math.min(1, 0.2 + 0.08 * Math.max(0, hands))));
// the victim feels it: 60% at zero, stealth and hands help a little each, never below 10%
export const noticeOdds = (stealth: number, hands: number) => Math.max(0.1, 0.6 - 0.03 * Math.max(0, stealth) - 0.02 * Math.max(0, hands));
// each bystander in sight sees it half the time
export const SEE_ODDS = 0.5;
// talking your way out: brains and public speaking
export const talkOdds = (brains: number, speaking: number) => Math.min(0.9, 0.15 + 0.06 * Math.max(0, brains) + 0.03 * Math.max(0, speaking));
// first offense ƒ500, then +ƒ500 each time (first stays within the ƒ1000 cap the rules set)
export const fineFor = (offense: number) => 500 * Math.max(1, offense);

export type Report = { witnessId: string; witnessName: string; victimName: string; amount: number; floor: string; at: number; stage: "walking" | "coming" };
export type Record_ = { offenses: number; talkedOut: number };
export function loadRecord(): Record_ {
  try { const r = JSON.parse(localStorage.getItem(POCKET_KEY) ?? "null"); if (r && typeof r.offenses === "number") return r; } catch { /* fresh */ }
  return { offenses: 0, talkedOut: 0 };
}
export function saveRecord(r: Record_) { try { localStorage.setItem(POCKET_KEY, JSON.stringify(r)); } catch { /* private mode */ } }
