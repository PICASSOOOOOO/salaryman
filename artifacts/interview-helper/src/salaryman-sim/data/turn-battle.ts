/**
 * [SIMPLE] Turn-based fights (user, Dec 21: "fighting and stealing can exist on mobile but more like a turn-based classic
 * RPG"; "the desktop should be live, all of it, like action adventure"; turn-based keeps the phone's few controls).
 * The same numbers as the live fight: the player's swing still goes through `strike` (stamina, weapon, combo, knockdown,
 * kills, fines); this file only decides what the other side does on its turn, and how hard it lands.
 */
import { GUARD_FACTOR } from "../engine/combat";

export type FoeMove = "attack" | "guard" | "breathe";
export type FoeLike = { npcRole?: string; id: string; wind?: number };

/** Hits a little harder for security and the family's muscle, as in the live fight. */
export function foeBase(f: FoeLike): number {
  return f.npcRole === "security" || f.id === "yakuza-bodyguard" || f.id.startsWith("yakuza-guard") ? 6 : 3;
}

/** What the other side does on its turn: a spent fighter catches their breath, a careful one guards now and then. */
export function foeMove(f: FoeLike, roll: number): FoeMove {
  const wind = f.wind ?? 0;
  if (wind >= 0.85) return "breathe";
  if (roll < 0.18) return "guard";
  return "attack";
}

/** How hard their blow lands on you: softer the more winded they are; a quarter through your guard. */
export function foeDamage(f: FoeLike, guarding: boolean): number {
  const raw = Math.max(1, Math.round(foeBase(f) * (1 - (f.wind ?? 0) * 0.6)));
  return guarding ? Math.floor(raw * GUARD_FACTOR) : raw;
}

/** Each swing winds them; a breather gives most of it back. */
export function windAfter(f: FoeLike, move: FoeMove): number {
  const w = f.wind ?? 0;
  if (move === "attack") return Math.min(1, w + (f.npcRole === "security" ? 0.09 : 0.13));
  if (move === "breathe") return Math.max(0, w - 0.4);
  return Math.max(0, w - 0.05);
}

/** Running away: ENERGY helps, being winded hurts, a guard or the muscle is harder to shake. */
export function runOdds(energy: number, stamina: number, f: FoeLike): number {
  const base = 0.45 + energy * 0.04 - (stamina < 1 ? 0.15 : 0) - (foeBase(f) > 3 ? 0.15 : 0);
  return Math.max(0.1, Math.min(0.85, base));
}
