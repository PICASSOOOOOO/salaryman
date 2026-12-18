/**
 * The depth layer under every conversation (user, Dec 17: "the dialog system needs to be deep"). Each person keeps a
 * memory of you: how often you have met, how they feel about you (disposition, -100 to 100), and what has passed
 * between you (flags). Speech checks (PERSUADE, INTIMIDATE, LIE, CHARM) roll against your body stats and their
 * feelings, with the odds shown before you choose. Saved on the device under salaryman.* (so it travels with the save).
 */
import type { StatKey } from "./stats";

export type Rapport = { met: number; disp: number; flags: string[]; last: number };
export type CheckKind = "persuade" | "intimidate" | "lie" | "charm";
export const CHECK_STAT: Record<CheckKind, StatKey> = { persuade: "brains", intimidate: "attack", lie: "stealth", charm: "brains" };
export const CHECK_LABEL: Record<CheckKind, string> = { persuade: "PERSUADE", intimidate: "INTIMIDATE", lie: "LIE", charm: "CHARM" };

const KEY = "salaryman.sim.rapport";
let cache: Record<string, Rapport> | null = null;
function all(): Record<string, Rapport> {
  if (cache) return cache;
  try { cache = JSON.parse(globalThis.localStorage?.getItem(KEY) || "{}") as Record<string, Rapport>; } catch { cache = {}; }
  return cache!;
}
function persist() { try { globalThis.localStorage?.setItem(KEY, JSON.stringify(all())); } catch { /* full */ } }
export const rapportOf = (pid: string): Rapport => all()[pid] ?? { met: 0, disp: 0, flags: [], last: 0 };
export function updateRapport(pid: string, f: (r: Rapport) => Rapport): Rapport {
  const next = f({ ...rapportOf(pid), flags: [...rapportOf(pid).flags] });
  next.disp = Math.max(-100, Math.min(100, Math.round(next.disp)));
  all()[pid] = next; persist();
  return next;
}
/** For tests: start clean. */
export const resetRapport = () => { cache = {}; persist(); };

export type Tier = "hostile" | "cold" | "neutral" | "warm" | "close";
export const tierOf = (d: number): Tier => (d <= -50 ? "hostile" : d <= -15 ? "cold" : d < 20 ? "neutral" : d < 55 ? "warm" : "close");

/** How they open when you come back: they remember you, and it shows. Empty on a first meeting. */
export function memoLine(r: Rapport, now = Date.now()): string {
  if (r.met === 0) return "";
  const t = tierOf(r.disp);
  const gap = now - r.last;
  const soon = gap < 15 * 60e3, long = gap > 3 * 864e5;
  if (t === "hostile") return soon ? "You again. Make it fast." : "I remember you. I wish I didn't.";
  if (t === "cold") return long ? "Oh. You're back." : "What is it this time?";
  // greetings follow the real clock (AUTOPILOT 4: time-aware dialogue)
  const h = new Date(now).getHours();
  const tod = h >= 5 && h < 12 ? "morning" : h < 17 ? "afternoon" : h < 21 ? "evening" : "night";
  const late = h >= 23 || h < 5;
  if (t === "close") return long ? "There you are! It's been days." : late ? "Up late again? Me too." : `Good ${tod}, friend. Good to see you.`;
  if (t === "warm") return soon ? "Back already?" : late ? "Still up? Long night for both of us." : `Good ${tod}. Ah, you again. Good.`;
  if (soon) return "";
  return long ? "I think we've met before." : late ? "Bit late to be wandering, isn't it?" : `${tod === "night" ? "Evening" : `Good ${tod}`}.`;
}

/** Odds of a speech check: your stat, how they feel about you, and how hard the ask is. Intimidation works against
 * people who do not like you anyway; charm and persuasion work on people who do. */
export function checkOdds(kind: CheckKind, stats: Partial<Record<StatKey, number>> | undefined, disp: number, base = 0.35): number {
  const s = stats?.[CHECK_STAT[kind]] ?? 0;
  const feel = kind === "intimidate" ? -disp / 400 : kind === "lie" ? 0 : disp / 250;
  return Math.max(0.05, Math.min(0.95, base + s * 0.06 + feel));
}

/** Whether a reply can show, given what they think of you and what has passed between you. */
export type When = { minDisp?: number; maxDisp?: number; flag?: string; notFlag?: string; metMin?: number };
export function allowed(w: When | undefined, r: Rapport): boolean {
  if (!w) return true;
  if (w.minDisp !== undefined && r.disp < w.minDisp) return false;
  if (w.maxDisp !== undefined && r.disp > w.maxDisp) return false;
  if (w.flag && !r.flags.includes(w.flag)) return false;
  if (w.notFlag && r.flags.includes(w.notFlag)) return false;
  if (w.metMin !== undefined && r.met < w.metMin) return false;
  return true;
}
export const allRapport = (): Readonly<Record<string, Rapport>> => all();
