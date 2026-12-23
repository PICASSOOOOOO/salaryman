/**
 * Security at Banco Ombra (user, Dec 23: "the bank should for sure have security"; "security should be difficult to kill;
 * they're armored and have guns"). MUSCLE holds the contract: two guards inside the street-side door, one at the way to the
 * vault, one walking the hall, day and night. A weapon in your hand gets one warning. Anyone turning on you in here answers
 * to them, and in THE OMBRA JOB the first people through the vault door are these ones, with their guns out.
 */
import { BANK_NAME, bankSpot, bankUnit } from "./tower-floors";

export const BANK_EMPLOYER = BANK_NAME;
/** Seconds a weapon may stay in your hand after they tell you to put it away. */
export const WARN_SECS = 8;
export type BankPost = { id: string; name: string; at: Array<{ x: number; y: number }> };
export const BANK_POSTS: BankPost[] = [
  { id: "bank-guard-1", name: "Bank Guard", at: [bankSpot(-5, 2)] },
  { id: "bank-guard-2", name: "Bank Guard", at: [bankSpot(5, 2)] },
  { id: "bank-guard-3", name: "Vault Guard", at: [bankSpot(-3, 6)] },
  { id: "bank-guard-4", name: "Bank Guard", at: [bankSpot(-6, 4), bankSpot(6, 4)] },
];
export const isBankGuard = (id: string): boolean => id.startsWith("bank-guard-");
/** Inside the bank, the vault included. */
export function inBank(x: number, y: number): boolean {
  return x >= bankUnit.x0 && x <= bankUnit.x1 && y >= bankUnit.y0 && y <= bankUnit.y1;
}
/** What a drawn weapon gets you: a warning, then guns, then nothing once it is away again. */
export function weaponRule(drawn: boolean, warnedAt: number, now: number): "calm" | "warn" | "wait" | "act" {
  if (!drawn) return "calm";
  if (!warnedAt) return "warn";
  return now - warnedAt >= WARN_SECS * 1000 ? "act" : "wait";
}
