/**
 * Who in the city rides (user, Dec 19: "NPCs can buy, own and take them to repair businesses too; some NPCs save their
 * money just to buy one"). From each person's id alone, the same for every player:
 * - about one in nine owns a 150 (mostly electric, a few gas two-strokes, now and then a golf cart);
 * - about one in seven is saving for one, a little every day, and buys it the day the savings reach the price
 *   (so the number of riders in the tower slowly grows);
 * - owners bring their rides to ORIGINAL PAINT's garage now and then, and the bays show whose is up on the hoist.
 */
import { ROSTER } from "./roster";
import { PATRONS } from "./patrons";
import { dayOf } from "./pablo-corp";
import { PARTS, PART_IDS, type PartId } from "./vehicles";

const unit = (seed: string) => {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
};
const PAINT_LIST = ["bianco", "rosso", "giallo", "azzurro", "mint", "nero"] as const;
export type NpcRide = { paint: string; engine: "electric" | "gas"; cart: boolean };
export type Riding =
  | { kind: "owner"; ride: NpcRide; since: number }
  | { kind: "saver"; ride: NpcRide; saved: number; price: number; daysLeft: number };

const PRICE = (r: NpcRide) => (r.cart ? 28_000 : r.engine === "gas" ? 48_000 : 12_000);
function wanted(id: string): NpcRide {
  const g = unit(`${id}:ride-kind`);
  return { paint: PAINT_LIST[Math.floor(unit(`${id}:ride-paint`) * PAINT_LIST.length)], engine: g < 0.12 ? "gas" : "electric", cart: g > 0.93 };
}

/** Does this person ride, or save for one? `day` is the economy day (data/pablo-corp.ts dayOf). */
export function ridingOf(id: string, day = dayOf(Date.now())): Riding | null {
  const h = unit(`${id}:rides`);
  const ride = wanted(id);
  if (h < 0.11) return { kind: "owner", ride, since: day - Math.floor(unit(`${id}:owned`) * 900) };
  if (h >= 0.25) return null;
  // a saver puts by ƒ40 to ƒ220 a day, and started some time in the last year
  const perDay = 40 + Math.floor(unit(`${id}:save-rate`) * 180);
  const started = day - Math.floor(unit(`${id}:save-start`) * 360);
  const price = PRICE(ride);
  const need = Math.ceil(price / perDay);
  if (day >= started + need) return { kind: "owner", ride, since: started + need };
  const saved = Math.min(price, (day - started) * perDay);
  return { kind: "saver", ride, saved, price, daysLeft: Math.max(1, started + need - day) };
}

const NAME = (r: NpcRide) => (r.cart ? `GOLF CART ${r.paint.toUpperCase()}` : r.engine === "gas" ? `150 ${r.paint.toUpperCase()}` : `150 ELECTRIC ${r.paint.toUpperCase()}`);
export const npcRideName = NAME;
/** The scene's look string for an NPC's ride (paint|engine|mods). */
export const npcRideLook = (r: NpcRide) => `${r.paint}|${r.engine}|${r.cart ? "cart" : ""}`;

type Person = { id: string; name: string };
let OWNERS_DAY = -1;
let OWNERS: Array<Person & { ride: NpcRide }> = [];
/** Everyone in the city who owns one today (roster and patrons). */
export function owners(day = dayOf(Date.now())): Array<Person & { ride: NpcRide }> {
  if (day === OWNERS_DAY) return OWNERS;
  const out: Array<Person & { ride: NpcRide }> = [];
  for (const p of [...ROSTER, ...PATRONS] as Person[]) {
    const r = ridingOf(p.id, day);
    if (r?.kind === "owner") out.push({ id: p.id, name: p.name, ride: r.ride });
  }
  OWNERS_DAY = day; OWNERS = out;
  return out;
}

export type BayJob = { owner: string; ownerId: string; ride: NpcRide; part: PartId };
/**
 * What is up on each hoist this hour: about two bays in three hold someone's scooter in for one part (tires and brakes
 * most often, as they wear first), the same for every player. The garage opens 7 AM to 9 PM; at night the bays stand empty.
 */
export function baysAt(now: Date, count: number): Array<BayJob | null> {
  const h = now.getHours();
  if (h < 7 || h >= 21) return Array.from({ length: count }, () => null);
  const list = owners(dayOf(now.getTime()));
  if (!list.length) return Array.from({ length: count }, () => null);
  const slot = `${dayOf(now.getTime())}:${h}`;
  const wear = PART_IDS.map((p) => PARTS[p].wear), total = wear.reduce((a, b) => a + b, 0);
  return Array.from({ length: count }, (_, k) => {
    if (unit(`${slot}:bay${k}:busy`) > 0.66) return null;
    const o = list[Math.floor(unit(`${slot}:bay${k}:who`) * list.length)];
    let r = unit(`${slot}:bay${k}:part`) * total, part: PartId = PART_IDS[0];
    for (let i = 0; i < PART_IDS.length; i++) { r -= wear[i]; if (r <= 0) { part = PART_IDS[i]; break; } }
    return { owner: o.name, ownerId: o.id, ride: o.ride, part };
  });
}

/** A line about it when you talk to them, or "" for people who don't ride. */
export function rideTalk(id: string, day = dayOf(Date.now())): string {
  const r = ridingOf(id, day);
  if (!r) return "";
  const n = NAME(r.ride);
  if (r.kind === "owner") return day - r.since < 7 ? `Just bought a ${n}. Saved for it forever. Worth every ƒ.` : unit(`${id}:${day}:talk`) < 0.5 ? `Got a ${n}. Original Paint keeps it running. Built to last.` : `My ${n}'s the best thing I own. Barely needs a thing.`;
  const pct = Math.round((r.saved / r.price) * 100);
  return r.daysLeft <= 7 ? `Nearly there. ${r.daysLeft} more day${r.daysLeft === 1 ? "" : "s"} and the ${n} is mine.` : `Putting a little by every day for a ${n}. ${pct}% of the way.`;
}
