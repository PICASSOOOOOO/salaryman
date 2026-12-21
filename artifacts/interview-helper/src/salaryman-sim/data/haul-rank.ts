import { haulBoost } from "./events";
/** Hauling ranks (Star Citizen's hauling career, Dec 20 notes): crates delivered build a rank that pays more. Working names. */
const KEY = "salaryman.sim.hauled";
export const HAUL_RANKS = [
  { name: "ROOKIE", from: 0, bonus: 0 },
  { name: "HAULER", from: 10, bonus: 0.1 },
  { name: "FREIGHT HAND", from: 30, bonus: 0.25 },
  { name: "DOCK BOSS", from: 75, bonus: 0.5 },
];
export const rankOf = (n: number) => [...HAUL_RANKS].reverse().find((r) => n >= r.from)!;
export const hauled = (): number => { try { return Math.max(0, Number(localStorage.getItem(KEY)) || 0); } catch { return 0; } };
/** Records `n` crates delivered; returns the pay multiplier for them and the new rank's name if it just went up. */
export function recordHaul(n: number): { mult: number; up?: string } {
  const before = hauled(), after = before + n;
  try { localStorage.setItem(KEY, String(after)); } catch { /* storage off */ }
  const r0 = rankOf(before), r1 = rankOf(after);
  return { mult: (1 + r0.bonus) * haulBoost(), up: r1.name !== r0.name ? r1.name : undefined };
}
