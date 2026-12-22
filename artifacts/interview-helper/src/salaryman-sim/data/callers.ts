/**
 * People who come to your office (user, Dec 22: "if an outside player or NPC comes to visit, business as usual"; "the
 * secretary will handle it"). In business hours someone from another building may call at the suite you hold: a client with
 * work, a salesperson, or a spy a rival sent for your files (user: "corporate espionage", part of OFFICE POLITICS). Your
 * front desk announces them and, if trained, tells you when something is off. When you are out, the desk decides alone.
 * One caller an hour at most, decided by the suite and the hour.
 */
import { PATRONS, type Patron } from "./patrons";
import type { RaidBy } from "./raids";

export type CallerKind = "client" | "sales" | "spy";
export type Caller = { id: string; name: string; from: string; kind: CallerKind; says: string; fee: number; minute: number; by: RaidBy };
export const CALLER_KEY = "salaryman.sim.callerHour";
export const CALLER_WAIT_MS = 75_000;
export const CALLER_STAY_MS = 25_000;
const SAYS: Record<CallerKind, readonly string[]> = {
  client: ["HAS WORK FOR YOU", "WANTS A QUOTE", "WAS TOLD YOU'RE GOOD"],
  sales: ["IS SELLING PRINTER INK", "HAS AN OFFER YOU'LL LOVE", "IS SELLING INSURANCE"],
  // a spy says what a client would say
  spy: ["HAS WORK FOR YOU", "WANTS A QUOTE", "WAS TOLD YOU'RE GOOD"],
};
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
/** Who calls at this suite this hour (epoch hour, local clock hour), if anyone: 9 AM to 6 PM, about two hours in five. */
export function callerAt(slotId: string, hour: number, clockHour: number): Caller | null {
  const k = `${slotId}:${hour}`;
  if (clockHour < 9 || clockHour >= 18 || hash(`call:${k}`) >= 0.4) return null;
  const p: Patron = PATRONS[Math.floor(hash(`who:${k}`) * PATRONS.length)];
  const r = hash(`why:${k}`);
  const kind: CallerKind = r < 0.55 ? "client" : r < 0.8 ? "sales" : "spy";
  return {
    id: `caller-${hour}`, name: p.name, from: p.workplace, kind,
    says: SAYS[kind][Math.floor(hash(`says:${k}`) * SAYS[kind].length)],
    fee: Math.round((150 + hash(`fee:${k}`) * 450) / 10) * 10,
    minute: Math.floor(hash(`min:${k}`) * 50), by: hash(`by:${k}`) < 0.75 ? "rival" : "suits",
  };
}
/** Does the desk spot a spy? `skill` is the receptionist's training, 0-100; null means nobody is on the desk. */
export const deskSpots = (c: Caller, skill: number | null): boolean => c.kind === "spy" && skill !== null && hash(`spot:${c.id}:${c.name}`) < 0.1 + Math.min(100, Math.max(0, skill)) * 0.008;
/** What happens when they come in: a client pays, a spy leaves with your client list, a salesperson only talks. */
export const visitResult = (c: Caller): number => (c.kind === "client" ? c.fee : c.kind === "spy" ? -c.fee : 0);
/** With you out, the desk handles it: a client books at half the fee; a spy gets past a desk that did not spot them. */
export function deskAlone(c: Caller, skill: number | null): { delta: number; text: string } {
  const who = c.name.toUpperCase();
  if (skill === null) return { delta: 0, text: `${who} CAME BY · NOBODY WAS ON YOUR FRONT DESK` };
  if (c.kind === "client") return { delta: Math.round(c.fee / 2), text: `YOUR FRONT DESK BOOKED ${who} · +ƒ${Math.round(c.fee / 2)}` };
  if (c.kind === "sales") return { delta: 0, text: `YOUR FRONT DESK SENT A SALESPERSON AWAY` };
  return deskSpots(c, skill) ? { delta: 0, text: `YOUR FRONT DESK TURNED A SPY AWAY · ${who}` } : { delta: -c.fee, text: `A SPY GOT PAST YOUR FRONT DESK · CLIENTS LOST · -ƒ${c.fee}` };
}
