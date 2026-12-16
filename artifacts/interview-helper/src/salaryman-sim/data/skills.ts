import type { StatKey, Stats } from "./stats";
/**
 * Skill points (user, Dec 16): every level past 1 gives one point. A point goes into the body (one stat +1, up to 10)
 * or into the permanent record (one industry folder of the file cabinet, up to 20). Choices are permanent for now.
 */
export type SkillFile = { stats: Partial<Record<StatKey, number>>; folders: Record<string, number>; spent: number };
export const STAT_CAP = 10;
export const FOLDER_CAP = 20;
export const EMPTY_FILE: SkillFile = { stats: {}, folders: {}, spent: 0 };
export const pointsAvailable = (level: number, f: SkillFile) => Math.max(0, level - 1 - f.spent);
export function withFile(base: Stats, f: SkillFile): Stats {
  const out = { ...base };
  for (const [k, v] of Object.entries(f.stats)) out[k as StatKey] = Math.min(STAT_CAP, (out[k as StatKey] ?? 0) + (v ?? 0));
  return out;
}
export function spendStat(f: SkillFile, k: StatKey, base: Stats, level: number): SkillFile | null {
  if (pointsAvailable(level, f) < 1 || (base[k] ?? 0) + (f.stats[k] ?? 0) >= STAT_CAP) return null;
  return { ...f, stats: { ...f.stats, [k]: (f.stats[k] ?? 0) + 1 }, spent: f.spent + 1 };
}
export function spendFolder(f: SkillFile, folder: string, level: number): SkillFile | null {
  if (pointsAvailable(level, f) < 1 || (f.folders[folder] ?? 0) >= FOLDER_CAP) return null;
  return { ...f, folders: { ...f.folders, [folder]: (f.folders[folder] ?? 0) + 1 }, spent: f.spent + 1 };
}
export const SKILL_KEY = "salaryman.skillfile";
export function loadFile(): SkillFile {
  try { const f = JSON.parse(localStorage.getItem(SKILL_KEY) ?? "null") as SkillFile | null; return f && typeof f.spent === "number" ? f : EMPTY_FILE; } catch { return EMPTY_FILE; }
}
