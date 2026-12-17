/**
 * Decay and the people it brings in (user, Dec 17): the modern office is a city, the lobby most of all. Kept up, the
 * tower stays solarpunk; left alone, it slides into cyberpunk (the neon already follows care, see upkeep.ts). Refugees
 * from outside make camps round fire barrels for heat and light, thieves work out of the camps, and there is not
 * enough security to stop them all. Pablo's hold weakens as care falls. Camps come from the care of the last seven
 * days, so the same problems stand for everyone, and last for days until the building is cared for again.
 */
import { careAt } from "./upkeep";
import { X, Y } from "./plate-cuts";

export const NEGLECT_CARE = 0.6;
/** Days in a row, up to seven, that the building has been neglected. */
export function neglectDays(day: number, care = careAt): number {
  let n = 0;
  for (let d = day; d > day - 7 && d >= 0; d--) { if (care(d) < NEGLECT_CARE) n++; else break; }
  return n;
}
/** Where camps take hold: out-of-the-way ends of the service walkways and halls, in the order they fill. */
export const CAMP_SPOTS: ReadonlyArray<{ x: number; y: number }> = [
  { x: X(40), y: Y(200) }, { x: X(188), y: Y(200) }, { x: X(40), y: Y(30) }, { x: X(188), y: Y(30) },
  { x: X(62), y: Y(205) }, { x: X(166), y: Y(205) }, { x: X(40), y: Y(115) }, { x: X(188), y: Y(115) },
];
/** How many camps stand: none while the building is cared for; more the lower care sinks and the longer it lasts. */
export function campCount(care: number, neglect: number): number {
  if (care >= 0.75 && neglect === 0) return 0;
  return Math.max(0, Math.min(CAMP_SPOTS.length, Math.ceil((0.75 - care) * 10) + neglect));
}
/** Camps spread up the building from the lobby (user, Dec 17): the vacant floors above fill once the lobby is crowded,
 *  two fewer per floor going up. Residential floors (11 and up) keep their own doors shut. */
export function floorCamps(floorId: string, lobbyCamps: number): number {
  if (floorId === "01") return lobbyCamps;
  const n = Number(floorId);
  if (!Number.isFinite(n) || n < 2 || n > 10) return 0;
  return Math.max(0, Math.min(CAMP_SPOTS.length, lobbyCamps - 3 - (n - 2) * 2));
}
/** Thieves working out of the camps: one for every two camps. */
export const thiefCount = (camps: number) => Math.floor(camps / 2);
/** The chance security in sight still stops a theft: falls as the camps outgrow the guards. */
export const guardOdds = (camps: number) => Math.max(0.25, 1 - camps * 0.1);
/** Pablo's hold on his tower. */
export const pabloHold = (care: number) => (care >= 0.75 ? "STRONG" : care >= 0.5 ? "FADING" : "BROKEN");

const FIRST = ["Amar", "Lena", "Kofi", "Ines", "Tariq", "Mei", "Oleg", "Rosa", "Sami", "Dara", "Ivo", "Nadia", "Pavel", "Zara", "Ken", "Lula"];
const LAST = ["from the river camps", "from the east blocks", "from the flooded quarter", "from the rail yards", "from the old port", "from the south ring"];
export type Refugee = { id: string; name: string; from: string; x: number; y: number };
/** The people round one camp: two to four of them, standing close to the fire. */
export function campPeople(k: number): Refugee[] {
  const c = CAMP_SPOTS[k];
  const n = 2 + (k * 5 + 1) % 3;
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2 + k;
    return { id: `refugee-${k}-${i}`, name: FIRST[(k * 3 + i * 5) % FIRST.length], from: LAST[(k + i) % LAST.length], x: Math.round(c.x + Math.cos(a) * 2), y: Math.round(c.y + Math.sin(a) * 2) };
  });
}
export const REFUGEE_LINES = [
  "Outside is worse. Here at least the walls hold.",
  "Pablo's men used to clear us out. They stopped coming down.",
  "The fire's free. Sit if you're cold.",
  "We take shifts sleeping. Things walk off in the night.",
  "Nobody fixes the lights anymore. So we make our own.",
  "If the building gets looked after again, they'll move us on. Can't blame them.",
];
/** Standing at a fire warms you: a little heart back, in steps. */
export const FIRE_REACH = 2.5;
export const FIRE_WARMTH = { label: "THE FIRE'S WARMTH", pointsPerSec: 4, seconds: 20 };
