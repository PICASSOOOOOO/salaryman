/**
 * Households: who lives with whom. Apartment dwellers (data/lives.ts assignHomes) are grouped into
 * married couples, families with children, and people who live alone, and each household gets a real
 * suite on a residential floor (homes are zoned from floor 11 up). Children are not staff: they live at
 * home with their parents and are awake through the day.
 */
import { GIVEN, ROSTER, type RosterNpc } from "./roster";
import { assignHomes, isAsleep, isWorking } from "./lives";
import { PATRON_FLOORS, isPatronId, patronById, patronWhere, upstairsPatrons } from "./patrons";

/** Residential floors that are open today (more stack above as the tower fills). */
export const RESIDENTIAL_FLOORS = ["11", "12"] as const;
/** Staff apartments are all on 11; 12 is left for players' homes. */
export const STAFF_APARTMENTS = "11";
export const isResidentialFloor = (id: string) => (RESIDENTIAL_FLOORS as readonly string[]).includes(id);

export type Child = { id: string; name: string; age: number };
/** The hotel (floor 13) and the second hostel (floor 14): rooms and dorms instead of apartments. */
export const HOTEL_FLOOR = "13";
export const HOSTEL_FLOOR = "14";
export const LIVING_FLOORS = [...RESIDENTIAL_FLOORS, HOTEL_FLOOR, HOSTEL_FLOOR] as const;

export type Household = {
  id: string;
  surname: string;
  kind: "family" | "couple" | "single" | "hotel" | "dorm";
  adults: RosterNpc[];
  children: Child[];
  floorId: string;
  /** Staff live small and close together: several homes share one suite (a block), each in its own corner of it. */
  block: number;
  /** Which home in the block (0-based), and how many share it. */
  slot: number;
  of: number;
};

const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
};
const surnameOf = (n: RosterNpc) => n.name.split(" ").slice(-1)[0];

/** Homes per suite: small staff units, packed so most suites stay free for players to rent. */
export const PER_BLOCK = { apartment: 4, hotel: 6, dorm: 1 } as const;
/** Bunks per hostel dorm. */
const DORM_SIZE = 12;

export function buildHouseholds(roster: readonly RosterNpc[] = ROSTER): Household[] {
  const homes = assignHomes(roster);
  const dwellers = roster.filter((n) => homes.get(n.id)?.kind === "apartment").sort((a, b) => (a.id < b.id ? -1 : 1));
  const out: Household[] = [];
  const taken = new Set<string>();
  for (let i = 0; i < dwellers.length; i += 1) {
    const a = dwellers[i];
    if (taken.has(a.id)) continue;
    taken.add(a.id);
    // about half marry someone else in the apartments (never someone from their own unit)
    const partner = hash(`${a.id}:marry`) < 0.5 ? dwellers.slice(i + 1).find((b) => !taken.has(b.id) && b.unitId !== a.unitId) : undefined;
    if (partner) taken.add(partner.id);
    const surname = surnameOf(a);
    const kids = partner && hash(`${a.id}:kids`) < 0.6 ? 1 + Math.floor(hash(`${a.id}:kidcount`) * 3) : 0;
    const children: Child[] = Array.from({ length: kids }, (_, k) => {
      const id = `child:${a.id}:${k}`;
      // never a parent's own first name
      const parents = new Set([a, partner].filter(Boolean).map((p) => p!.name.split(" ")[0]));
      const pool = GIVEN.filter((g) => !parents.has(g));
      return { id, name: `${pool[Math.floor(hash(`${id}:name`) * pool.length)]} ${surname}`, age: 3 + Math.floor(hash(`${id}:age`) * 14) };
    });
    out.push({ id: `home:${a.id}`, surname, kind: kids ? "family" : partner ? "couple" : "single", adults: partner ? [a, partner] : [a], children, floorId: STAFF_APARTMENTS, block: 0, slot: 0, of: 1 });
  }
  // staff apartments: four small units to a suite, all on floor 11 (floor 12 stays free for players' homes)
  out.forEach((h, k) => { h.block = Math.floor(k / PER_BLOCK.apartment); h.slot = k % PER_BLOCK.apartment; h.of = Math.min(PER_BLOCK.apartment, out.length - h.block * PER_BLOCK.apartment); });
  // the hotel: one or two guests a room (friends from work share), every suite in order
  const hotel = roster.filter((n) => homes.get(n.id)?.kind === "hotel").sort((a, b) => (a.unitId + a.id < b.unitId + b.id ? -1 : 1));
  let room = 0;
  for (let i = 0; i < hotel.length; room += 1) {
    const two = i + 1 < hotel.length && hotel[i + 1].unitId === hotel[i].unitId && hash(`${hotel[i].id}:share`) < 0.6;
    const guests = hotel.slice(i, i + (two ? 2 : 1));
    i += guests.length;
    out.push({ id: `room:${HOTEL_FLOOR}-${room + 1}`, surname: `ROOM ${HOTEL_FLOOR}${String(room + 1).padStart(2, "0")}`, kind: "hotel", adults: guests, children: [], floorId: HOTEL_FLOOR, block: Math.floor(room / PER_BLOCK.hotel), slot: room % PER_BLOCK.hotel, of: PER_BLOCK.hotel });
  }
  // the second hostel: dorms of six bunks for the hostel dwellers housed on 14
  const dorm = roster.filter((n) => homes.get(n.id)?.kind === "hostel" && homes.get(n.id)?.floorId === HOSTEL_FLOOR).sort((a, b) => (a.id < b.id ? -1 : 1));
  for (let d = 0; d * DORM_SIZE < dorm.length; d += 1) {
    out.push({ id: `dorm:${HOSTEL_FLOOR}-${d + 1}`, surname: `DORM ${String.fromCharCode(65 + (d % 26))}`, kind: "dorm", adults: dorm.slice(d * DORM_SIZE, (d + 1) * DORM_SIZE), children: [], floorId: HOSTEL_FLOOR, block: d, slot: 0, of: 1 });
  }
  // patrons who rent upstairs (data/patrons.ts): one whole suite a household, couples and singles, some with children
  if (roster === ROSTER) for (const floorId of PATRON_FLOORS) {
    const people = upstairsPatrons(floorId);
    let block = 0;
    for (let i = 0; i < people.length; block += 1) {
      const a = people[i];
      const two = i + 1 < people.length && hash(`${a.id}:pair`) < 0.45;
      const adults = people.slice(i, i + (two ? 2 : 1));
      i += adults.length;
      const surname = surnameOf(a);
      const kids = two && hash(`${a.id}:kids`) < 0.5 ? 1 + Math.floor(hash(`${a.id}:kidn`) * 2) : 0;
      const names = new Set(adults.map((x) => x.name.split(" ")[0]));
      const pool = GIVEN.filter((g) => !names.has(g));
      const children: Child[] = Array.from({ length: kids }, (_, k) => { const id = `child:${a.id}:${k}`; return { id, name: `${pool[Math.floor(hash(`${id}:name`) * pool.length)]} ${surname}`, age: 3 + Math.floor(hash(`${id}:age`) * 14) }; });
      out.push({ id: `phome:${a.id}`, surname, kind: kids ? "family" : two ? "couple" : "single", adults, children, floorId, block, slot: 0, of: 1 });
    }
  }
  return out;
}

export const HOUSEHOLDS: readonly Household[] = buildHouseholds();
export const householdsOn = (floorId: string) => HOUSEHOLDS.filter((h) => h.floorId === floorId);
export const householdOf = (personId: string) => HOUSEHOLDS.find((h) => h.adults.some((a) => a.id === personId) || h.children.some((c) => c.id === personId));

/** Who is home and awake right now: adults off work and out of bed, children from 7 AM to 9 PM. */
export function homeNow(h: Household, hour: number, roster: readonly RosterNpc[] = ROSTER): Array<{ id: string; name: string; adult: RosterNpc | null; age?: number }> {
  const now = new Date(); now.setHours(hour, 30, 0, 0);
  const adults = h.adults.filter((a) => (isPatronId(a.id) ? patronWhere(patronById(a.id)!, now) === "home" : !isWorking(a, hour, roster) && !isAsleep(a, hour, roster))).map((a) => ({ id: a.id, name: a.name, adult: a }));
  const kids = hour >= 7 && hour < 21 ? h.children.map((c) => ({ id: c.id, name: c.name, adult: null, age: c.age })) : [];
  return [...adults, ...kids];
}

/** The plate on the door. */
/** The plate on a block's door: who lives in it. */
export const blockName = (h: Household) => (h.id.startsWith("phome:") ? `${h.surname.toUpperCase()} RESIDENCE` : h.kind === "dorm" ? h.surname : h.kind === "hotel" ? `ROOMS ${h.floorId}${String(h.block * PER_BLOCK.hotel + 1).padStart(2, "0")}-${String(h.block * PER_BLOCK.hotel + PER_BLOCK.hotel).padStart(2, "0")}` : `STAFF QUARTERS ${String.fromCharCode(65 + h.block)}`);
export const residenceName = (h: Household) => (h.kind === "hotel" || h.kind === "dorm" ? h.surname : `${h.surname.toUpperCase()} RESIDENCE`);
