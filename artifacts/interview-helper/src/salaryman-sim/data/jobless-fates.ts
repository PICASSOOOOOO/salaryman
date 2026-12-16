/**
 * What became of the people who lost their jobs when the second Antique and Phone shops closed (user, Dec 16:
 * "they find work, start a business, beg or turn to crime"). Fixed, so every player sees the same tower.
 * One opened a corner store on floor 11 with two old coworkers; three were hired by lobby shops; two beg by the
 * street doors; one took to lifting wallets; the rest still check CLASSIFIEDS every day.
 */
import { ROSTER, type RosterNpc } from "./roster";

export type Fate = "founder" | "partner" | "hired" | "begging" | "crook" | "searching";

/** The corner store the founder opened, on the staff floor (data/tower-floors.ts places it). */
export const CORNER_STORE = { id: "11-corner-store", name: "Corner Store", type: "shop" as const };
const CLOSED_UNITS = ["05-antique", "05-phone"];
const HIRED_AT = ["Night Owl Cafe", "Tools", "Book"];

const RANK_ORDER: Record<string, number> = { owner: 0, manager: 1, "shift-lead": 2, staff: 3 };
/** The out-of-work, most senior first (the owner of the old Antique shop is the one with savings to start again). */
export const OUT_OF_WORK: readonly RosterNpc[] = ROSTER.filter((n) => CLOSED_UNITS.includes(n.unitId))
  .sort((a, b) => (RANK_ORDER[a.rank] ?? 9) - (RANK_ORDER[b.rank] ?? 9) || (a.id < b.id ? -1 : 1));

const PLAN: Fate[] = ["founder", "partner", "partner", "hired", "hired", "hired", "begging", "begging", "crook"];
export function fateOf(id: string): Fate | null {
  const i = OUT_OF_WORK.findIndex((n) => n.id === id);
  if (i < 0) return null;
  return PLAN[i] ?? "searching";
}
export const withFate = (fate: Fate) => OUT_OF_WORK.filter((n) => fateOf(n.id) === fate);
/** Who stands behind the corner store's counter: the founder by day, a partner otherwise. */
export function cornerKeeper(hour: number): RosterNpc | null {
  const [founder] = withFate("founder"), partners = withFate("partner");
  if (hour >= 8 && hour < 16) return founder ?? null;
  return partners[hour % Math.max(1, partners.length)] ?? founder ?? null;
}

/** What they say when stopped, by fate. */
export function fateLine(id: string, oldShop: string): string {
  const n = OUT_OF_WORK.findIndex((p) => p.id === id);
  switch (fateOf(id)) {
    case "founder": return `${oldShop} closed, so I opened my own place. Corner Store, floor eleven. Families need milk at midnight.`;
    case "partner": return "I work the Corner Store on eleven now. Smaller than the old shop, but nobody can close it on us.";
    case "hired": return `Hired at ${HIRED_AT[(n + 3) % HIRED_AT.length]}. Starting next week. Lost my job when ${oldShop} closed.`;
    case "begging": return `${oldShop} closed and the rent did not. Spare a few ƒ?`;
    case "crook": return "Just waiting for someone. Keep walking.";
    default: return `Out of work since ${oldShop} closed. I check CLASSIFIEDS every hour. Nothing yet.`;
  }
}
