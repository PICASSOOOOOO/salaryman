/**
 * Households: who lives with whom. Apartment dwellers (data/lives.ts assignHomes) are grouped into
 * married couples, families with children, and people who live alone, and each household gets a real
 * suite on a residential floor (homes are zoned from floor 11 up). Children are not staff: they live at
 * home with their parents and are awake through the day.
 */
import { GIVEN, ROSTER, type RosterNpc } from "./roster";
import { assignHomes, isAsleep, isWorking } from "./lives";

/** Residential floors that are open today (more stack above as the tower fills). */
export const RESIDENTIAL_FLOORS = ["11", "12"] as const;
export const isResidentialFloor = (id: string) => (RESIDENTIAL_FLOORS as readonly string[]).includes(id);

export type Child = { id: string; name: string; age: number };
/** The hotel (floor 13) and the second hostel (floor 14): rooms and dorms instead of apartments. */
export const HOTEL_FLOOR = "13";
export const HOSTEL_FLOOR = "14";
export const LIVING_FLOORS = [...RESIDENTIAL_FLOORS, HOTEL_FLOOR, HOSTEL_FLOOR] as const;
const DORM_BUNKS = 6;

export type Household = {
  id: string;
  surname: string;
  kind: "family" | "couple" | "single" | "hotel" | "dorm";
  adults: RosterNpc[];
  children: Child[];
  floorId: string;
  /** Suite index on the floor (0-based); the suite id is `${floorId}-${index + 1}`. */
  suite: number;
};

const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
};
const surnameOf = (n: RosterNpc) => n.name.split(" ").slice(-1)[0];

/**
 * Suites a residential floor gives to homes, spread along the plate (every third suite from the second),
 * so the rest stay for rent to players who want a home.
 */
export function homeSuites(count: number): number[] {
  return Array.from({ length: count }, (_, k) => 1 + k * 3);
}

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
    out.push({ id: `home:${a.id}`, surname, kind: kids ? "family" : partner ? "couple" : "single", adults: partner ? [a, partner] : [a], children, floorId: "", suite: -1 });
  }
  // deal households onto the residential floors, then give each a suite
  const perFloor = new Map<string, number>();
  out.forEach((h, k) => {
    h.floorId = RESIDENTIAL_FLOORS[k % RESIDENTIAL_FLOORS.length];
    const n = perFloor.get(h.floorId) ?? 0;
    perFloor.set(h.floorId, n + 1);
    h.suite = homeSuites(n + 1)[n];
  });
  // the hotel: one or two guests a room (friends from work share), every suite in order
  const hotel = roster.filter((n) => homes.get(n.id)?.kind === "hotel").sort((a, b) => (a.unitId + a.id < b.unitId + b.id ? -1 : 1));
  let room = 0;
  for (let i = 0; i < hotel.length; room += 1) {
    const two = i + 1 < hotel.length && hotel[i + 1].unitId === hotel[i].unitId && hash(`${hotel[i].id}:share`) < 0.6;
    const guests = hotel.slice(i, i + (two ? 2 : 1));
    i += guests.length;
    out.push({ id: `room:${HOTEL_FLOOR}-${room + 1}`, surname: `ROOM ${HOTEL_FLOOR}${String(room + 1).padStart(2, "0")}`, kind: "hotel", adults: guests, children: [], floorId: HOTEL_FLOOR, suite: room });
  }
  // the second hostel: dorms of six bunks for the hostel dwellers housed on 14
  const dorm = roster.filter((n) => homes.get(n.id)?.kind === "hostel" && homes.get(n.id)?.floorId === HOSTEL_FLOOR).sort((a, b) => (a.id < b.id ? -1 : 1));
  for (let d = 0; d * DORM_BUNKS < dorm.length; d += 1) {
    out.push({ id: `dorm:${HOSTEL_FLOOR}-${d + 1}`, surname: `DORM ${String.fromCharCode(65 + (d % 26))}${d >= 26 ? 2 : ""}`, kind: "dorm", adults: dorm.slice(d * DORM_BUNKS, (d + 1) * DORM_BUNKS), children: [], floorId: HOSTEL_FLOOR, suite: d * 2 });
  }
  return out;
}

export const HOUSEHOLDS: readonly Household[] = buildHouseholds();
export const householdsOn = (floorId: string) => HOUSEHOLDS.filter((h) => h.floorId === floorId);
export const householdOf = (personId: string) => HOUSEHOLDS.find((h) => h.adults.some((a) => a.id === personId) || h.children.some((c) => c.id === personId));

/** Who is home and awake right now: adults off work and out of bed, children from 7 AM to 9 PM. */
export function homeNow(h: Household, hour: number, roster: readonly RosterNpc[] = ROSTER): Array<{ id: string; name: string; adult: RosterNpc | null; age?: number }> {
  const adults = h.adults.filter((a) => !isWorking(a, hour, roster) && !isAsleep(a, hour, roster)).map((a) => ({ id: a.id, name: a.name, adult: a }));
  const kids = hour >= 7 && hour < 21 ? h.children.map((c) => ({ id: c.id, name: c.name, adult: null, age: c.age })) : [];
  return [...adults, ...kids];
}

/** The plate on the door. */
export const residenceName = (h: Household) => (h.kind === "hotel" || h.kind === "dorm" ? h.surname : `${h.surname.toUpperCase()} RESIDENCE`);
