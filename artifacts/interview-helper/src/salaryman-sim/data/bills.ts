/**
 * Bills on the front desk (user, Dec 22: "scams crime the mafia theft"; "anything from fraud to murder goes into that system"),
 * part of OFFICE POLITICS. An office with a front desk gets bills in business hours from the tower's own shops. Some are
 * fakes, and a fake always gives itself away to anyone who reads it: the sender's name is misspelled, the suite is not
 * yours, or it wants cash handed to the courier. A trained front desk points out that something is off. Pay a fake and the
 * money is gone (sue for FRAUD); refuse a real one and it comes back dearer.
 * One bill an hour at most, decided by the suite and the hour, the same on every device.
 */
import type { RaidBy } from "./raids";

export type Tell = "name" | "suite" | "cash";
export type Bill = { id: string; from: string; what: string; suite: string; how: string; amount: number; at: number; fake: boolean; tell?: Tell; by: RaidBy; refused?: boolean; flagged?: boolean };
export const BILLS_KEY = "salaryman.sim.bills";
export const BILL_DUE_MS = 24 * 3_600_000;
export const LATE = 1.25;
export const CAUGHT_XP = 15;

const SENDERS: ReadonlyArray<[string, string, number]> = [
  ["FIX & FLUX", "TERMINAL SERVICE", 180], ["VOLTAGE ALLEY", "COPIER TONER", 140], ["PIGMENT", "PAPER AND LETTERHEAD", 90],
  ["HALO LIGHTING", "TUBES AND BULBS", 110], ["WILD BLOOM", "LOBBY FLOWERS", 70], ["NIGHT OWL CAFE", "COFFEE FOR THE OFFICE", 95],
  ["LOCKBOX", "FILE STORAGE", 130], ["IRONCLAD TOOLWORKS", "DOOR REPAIRS", 210],
];
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
/** Swap two different neighboring letters: close enough to miss, wrong enough to catch. */
export function misspell(name: string, r: number): string {
  const at: number[] = [];
  for (let i = 1; i < name.length - 1; i++) if (/[A-Z]/.test(name[i]) && /[A-Z]/.test(name[i + 1]) && name[i] !== name[i + 1]) at.push(i);
  const i = at[Math.floor(r * at.length)];
  return i === undefined ? `${name}S` : name.slice(0, i) + name[i + 1] + name[i] + name.slice(i + 2);
}
/** The bill that lands on this suite's desk this hour, if any: 9 AM to 5 PM, about one hour in five, a third of them fakes. */
export function billAt(slotId: string, hour: number, clockHour: number): Bill | null {
  const k = `${slotId}:${hour}`;
  if (clockHour < 9 || clockHour >= 17 || hash(`bill:${k}`) >= 0.2) return null;
  const [name, what, base] = SENDERS[Math.floor(hash(`from:${k}`) * SENDERS.length)];
  const fake = hash(`fake:${k}`) < 0.35;
  const tell = fake ? (["name", "suite", "cash"] as const)[Math.floor(hash(`tell:${k}`) * 3)] : undefined;
  const [fl, no] = slotId.split("-");
  const wrong = `${fl}-${String(((Number(no) + 3 + Math.floor(hash(`sfx:${k}`) * 20)) % 70) + 1).padStart(2, "0")}`;
  return {
    id: `bill-${k}`, from: tell === "name" ? misspell(name, hash(`mis:${k}`)) : name, what, at: hour * 3_600_000, fake, tell,
    suite: tell === "suite" ? (wrong === slotId ? `${fl}-99` : wrong) : slotId,
    how: tell === "cash" ? "CASH TO THE COURIER ONLY" : "BANCO OMBRA TRANSFER",
    // a fake asks for more: that is the point of it
    amount: Math.round((base * (0.8 + hash(`amt:${k}`) * 0.7) * (fake ? 2.4 : 1)) / 5) * 5, by: hash(`by:${k}`) < 0.6 ? "gang" : "rival",
  };
}
/** Does the desk say something is off? `skill` is the receptionist's training, 0-100; null means nobody is on the desk. */
export const deskFlags = (b: Bill, skill: number | null): boolean => b.fake && skill !== null && hash(`flag:${b.id}`) < 0.1 + Math.min(100, Math.max(0, skill)) * 0.008;
export const owes = (b: Bill): number => (b.refused ? Math.round(b.amount * LATE) : b.amount);
export type Answer = { bills: Bill[]; pay: number; result: "paid" | "scammed" | "caught" | "late" };
/** Pay it or refuse it. */
export function answerBill(bills: readonly Bill[], id: string, pay: boolean): Answer | null {
  const b = bills.find((x) => x.id === id);
  if (!b) return null;
  const rest = bills.filter((x) => x.id !== id);
  if (pay) return { bills: rest, pay: owes(b), result: b.fake ? "scammed" : "paid" };
  if (b.fake) return { bills: rest, pay: 0, result: "caught" };
  return { bills: bills.map((x) => (x.id === id ? { ...x, refused: true } : x)), pay: 0, result: "late" };
}
/** A day on, whoever sent a fake gives up; a real one is collected. */
export function billsOverdue(bills: readonly Bill[], now: number): { bills: Bill[]; collect: Bill[] } {
  const old = bills.filter((b) => now - b.at > BILL_DUE_MS);
  return { bills: bills.filter((b) => now - b.at <= BILL_DUE_MS), collect: old.filter((b) => !b.fake) };
}
export function loadBills(): Bill[] {
  try { const v = JSON.parse(localStorage.getItem(BILLS_KEY) ?? "[]"); return Array.isArray(v) ? v.filter((b) => b && typeof b.id === "string" && Number.isFinite(b.amount) && Number.isFinite(b.at)).slice(0, 12) : []; } catch { return []; }
}
export function saveBills(b: readonly Bill[]): void { try { localStorage.setItem(BILLS_KEY, JSON.stringify(b)); } catch { /* private mode */ } }
