/**
 * The family's floor (user, Dec 17: the yakuza, Pablo's half brother's family; back-room deals): floor 09, a vacant
 * office floor nobody rents, where the family keeps a card table by the north lounge. The lieutenant there does the
 * back-room deals: a loan with no credit check (and no mercy), and a buy-in to the family's rackets. Names for the
 * half brother and the family are still to come from the user; until then they are "the family".
 */
import { X, Y } from "./plate-cuts";

export const FAMILY_FLOOR = "09";
export const FAMILY_TABLE = { x: X(114), y: Y(61) };
export const FAMILY_MEMBERS = [
  { id: "yakuza-lieutenant", name: "The Lieutenant", dx: 0, dy: -2, role: "lieutenant" as const },
  { id: "yakuza-guard-0", name: "A Family Man", dx: -4, dy: 1, role: "guard" as const },
  { id: "yakuza-guard-1", name: "A Family Man", dx: 4, dy: 1, role: "guard" as const },
];
/** The family's loan: ƒ5,000 now, ƒ6,500 back within three days. Miss it and you are at war with them. */
export const FAMILY_LOAN = { amount: 5_000, owe: 6_500, days: 3 };
export const LOAN_KEY = "salaryman.sim.familyLoan";
export type FamilyLoan = { owed: number; due: number; punished?: boolean };
export function loadFamilyLoan(): FamilyLoan | null {
  try { const o = JSON.parse(localStorage.getItem(LOAN_KEY) ?? "null") as FamilyLoan | null; return o && typeof o.owed === "number" && typeof o.due === "number" ? o : null; } catch { return null; }
}
export function saveFamilyLoan(l: FamilyLoan | null): void { try { if (l) localStorage.setItem(LOAN_KEY, JSON.stringify(l)); else localStorage.removeItem(LOAN_KEY); } catch { /* private mode */ } }
export const overdue = (l: FamilyLoan | null, now: number) => !!l && now > l.due;
/** The family's rackets as a business you can buy into (a stake, like the shops', but it moves yakuza standing). */
export const FAMILY_BUSINESS = "THE FAMILY";
export const GUARD_LINES = [
  "The Lieutenant sees people at the table. Mind your hands.",
  "This floor is not for rent. Ask anyone.",
  "Security does not come up here. Think about why.",
];
