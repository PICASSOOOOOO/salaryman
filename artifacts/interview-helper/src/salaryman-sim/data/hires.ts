/**
 * Hiring people (user, Dec 18: "people like this and all NPCs: we should have options for people to be hired"; "each
 * suite should come with a secretary, a reception type that guards the door and keeps order in our small lobby").
 * Anyone in the roster can be asked to work for you once you hold a suite. The out of work say yes at a modest wage;
 * someone with a job wants half again what they earn now, and the loyal may say no. Your first hire works the front
 * desk of your suite: RECEPTIONIST. Wages come out of the bank, then cash, every hour they are on shift (8 AM to 8 PM);
 * miss a payment and they quit.
 */
import { ROSTER, type RosterNpc } from "./roster";
import { dailyWage } from "./lives";
import { CLOSED_UNITS } from "./tower-floors";

export type HireRole = "RECEPTIONIST" | "ASSISTANT" | "TRAINEE";
export type Hire = { rosterId: string; name: string; role: HireRole; wage: number; slotId: string; hiredAt: number; paidThrough: number; shift?: DeskShift; /** 0-100, see training.ts */ trained?: number; trainedAt?: number; trainingUntil?: number; trainingCourse?: string; /** hours worked on shift, for their level (staff-levels in training.ts) */ workedHours?: number };
/** The front desk runs around the clock in three eight-hour legs (user, Dec 19: "we need a 24 3 leg shift"). */
export type DeskShift = 0 | 1 | 2;
export const DESK_SHIFTS: ReadonlyArray<{ from: number; to: number; label: string }> = [
  { from: 6, to: 14, label: "6 AM TO 2 PM" },
  { from: 14, to: 22, label: "2 PM TO 10 PM" },
  { from: 22, to: 6, label: "10 PM TO 6 AM" },
];
export const deskShiftAt = (hour: number): DeskShift => (hour >= 6 && hour < 14 ? 0 : hour >= 14 && hour < 22 ? 1 : 2);
/** Whether this hire works this hour: receptionists by their leg of the desk, everyone else 8 AM to 8 PM. */
export const hireOnShift = (h: Pick<Hire, "role" | "shift">, hour: number) => (h.role === "RECEPTIONIST" ? deskShiftAt(hour) === (h.shift ?? 0) : h.role === "TRAINEE" ? hour >= 10 && hour < 14 : onShift(hour));

export const SHIFT_FROM = 8, SHIFT_TO = 20;
export const onShift = (hour: number) => hour >= SHIFT_FROM && hour < SHIFT_TO;
export const MAX_HIRES = 6; // three front-desk legs, a trainee and two assistants

export const isOutOfWork = (n: RosterNpc) => CLOSED_UNITS.has(n.unitId);
/** What they want a day to work for you. */
export function askingWage(n: RosterNpc): number {
  if (isOutOfWork(n)) return 120;
  return Math.max(150, Math.round((dailyWage(n) * 1.5) / 10) * 10);
}
/** Whether someone with a job leaves it for you: the stubborn and the loyal (warm temper, kind) tend to stay. */
export function willJoin(n: RosterNpc, seed: number): boolean {
  if (isOutOfWork(n)) return true;
  const t = n.personality.traits;
  let p = 0.55;
  if (t.includes("stubborn")) p -= 0.2;
  if (t.includes("competitive")) p += 0.15;
  if (t.includes("reckless")) p += 0.1;
  if (n.personality.temper === "warm") p -= 0.1;
  return seed < p;
}
export const roleFor = (hires: readonly Hire[]): HireRole => (hires.some((h) => h.role === "RECEPTIONIST") ? "ASSISTANT" : "RECEPTIONIST");
/** The first desk leg with nobody on it, or null when the desk is covered round the clock. */
export const openDeskShift = (hires: readonly Hire[], slotId: string): DeskShift | null => ([0, 1, 2] as DeskShift[]).find((s) => !hires.some((h) => h.slotId === slotId && h.role === "RECEPTIONIST" && (h.shift ?? 0) === s)) ?? null;

const KEY = "salaryman.hires";
/** Who works for the player right now: they leave their old post and their place in tower life. */
export const HIRED: Set<string> = new Set();
export function loadHires(): Hire[] {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown;
    const list = Array.isArray(raw) ? (raw as Hire[]).filter((h) => h && ROSTER.some((n) => n.id === h.rosterId)).slice(0, MAX_HIRES) : [];
    HIRED.clear(); for (const h of list) HIRED.add(h.rosterId);
    return list;
  } catch { return []; }
}
export function saveHires(h: Hire[]): void { HIRED.clear(); for (const x of h) HIRED.add(x.rosterId); try { localStorage.setItem(KEY, JSON.stringify(h)); } catch { /* private mode */ } }

/** Hours of work owed since they were last paid (on-shift hours only). */
export function hoursOwed(h: Hire, now: number): number {
  let n = 0;
  for (let t = Math.floor(h.paidThrough / 3_600_000) + 1; t * 3_600_000 <= now && n < 48; t += 1) if (hireOnShift(h, new Date(t * 3_600_000).getHours())) n += 1;
  return n;
}
export const hourlyWage = (h: Hire) => Math.ceil(h.wage / (h.role === "RECEPTIONIST" ? 8 : SHIFT_TO - SHIFT_FROM));

/**
 * Reputation and favors (user, Dec 18: "sometimes people need you to do something for them before you hire them, or
 * they work for free because they like you and you have a good reputation"). How someone feels about you sets the
 * price: close friends (disposition 55+) or a POWERFUL house work for nothing, warm ones (25+) at three quarters.
 * Anyone who likes you (25+) or counts your house INFLUENTIAL comes when asked; the rest may want a favor first.
 */
export type Favor = { item: string; asked: number };
const BIG_HOUSE = ["POWERFUL", "A GREAT HOUSE"];
export function wageFor(n: RosterNpc, disp: number, tier = "NOBODY"): number {
  if (disp >= 55 || BIG_HOUSE.includes(tier)) return 0;
  const base = askingWage(n);
  return disp >= 25 ? Math.round((base * 0.75) / 10) * 10 : base;
}
export const likesYouEnough = (disp: number, tier = "NOBODY") => disp >= 25 || tier === "INFLUENTIAL" || BIG_HOUSE.includes(tier);
/** What they would like brought to them before they talk about working for you: something from a lobby counter. */
const FAVOR_ITEMS = ["NIGHT OWL DRIP", "STEEP JASMINE GREEN", "67 PORK RICE BOWL", "TOWER LAGER", "SUNPRESS MANGO JUICE", "NEON PORK DUMPLINGS", "KRAKK RICE CRACKERS", "VOLT COLA"];
export function favorFor(n: RosterNpc, seed: number): string { return FAVOR_ITEMS[Math.floor(seed * FAVOR_ITEMS.length) % FAVOR_ITEMS.length]; }
/** Half the people who would say no ask for a favor instead (the stubborn never do). */
export const asksFavor = (n: RosterNpc, seed: number) => !n.personality.traits.includes("stubborn") && seed < 0.5;
const FKEY = "salaryman.hires.favors";
export function loadFavors(): Record<string, Favor> { try { return JSON.parse(localStorage.getItem(FKEY) ?? "{}") as Record<string, Favor>; } catch { return {}; } }
export function saveFavors(f: Record<string, Favor>): void { try { localStorage.setItem(FKEY, JSON.stringify(f)); } catch { /* private mode */ } }
