/**
 * How well the building is looked after. Work orders pile up every day (wear, weather, breakage, decay);
 * the maintenance crews clear them. While the crews keep up, the tower is bright, warm and inviting. When
 * people leave, fall sick or die and work piles up, the lights fade and the neon rings out more: lots of neon
 * means nobody is taking care of the building and there is plenty of work to do. Deterministic by day.
 */
import { startWorkforce, stepDay, onDuty } from "./workforce";
import { ROSTER } from "./roster";

const CREW_UNITS = ["disaster-response", "construction", "power", "power-station", "water", "water-pumping", "plumbing-department", "lift-crew", "systems"];
const slug = (unitId: string) => unitId.replace(/^[0-9B]+[0-9]?-/, "");
/** Work-hours of repairs the tower needs per day, rising slowly as it ages. */
export const ordersPerDay = (day: number) => 190 + 0.05 * day + 25 * Math.sin(day / 3.1);
/** Work-hours one crew member clears per day. */
export const HOURS_PER_WORKER = 5.6;

const cache: { care: number[]; backlog: number; w: ReturnType<typeof startWorkforce> } = { care: [], backlog: 0, w: startWorkforce() };
/** Who is on the maintenance crews and fit for work today. */
export const crewOnDuty = (w = cache.w) => [...w.people.values()].filter((n) => CREW_UNITS.includes(slug(n.unitId)) && onDuty(w, n.id)).length;
export const crewSize = ROSTER.filter((n) => CREW_UNITS.includes(slug(n.unitId))).length;

/** Care from 0 (rotting) to 1 (spotless), from the pile of undone work. */
export const careFromBacklog = (backlog: number, day: number) => 1 / (1 + backlog / (ordersPerDay(day) * 1.5));

/** The building's care level on a given day, plus any hours of work the players have put in. */
export function careAt(day: number, playerHours = 0): number {
  for (let d = cache.care.length; d <= day; d++) {
    stepDay(cache.w, d);
    cache.backlog = Math.max(0, cache.backlog + ordersPerDay(d) - crewOnDuty() * HOURS_PER_WORKER);
    cache.care.push(careFromBacklog(cache.backlog, d));
  }
  const d = Math.max(0, day);
  const base = cache.care[d] ?? 1;
  return Math.min(1, base + playerHours / (ordersPerDay(d) * 6));
}
/** How strongly the neon rings out: nothing when the building is cared for, loud when it is not. */
export const neonLevel = (care: number) => Math.max(0, Math.min(1, (0.9 - care) / 0.6));
/** Overall brightness: full when cared for, down to about 55% when neglected. */
export const brightness = (care: number) => 0.55 + 0.45 * Math.max(0, Math.min(1, care));
