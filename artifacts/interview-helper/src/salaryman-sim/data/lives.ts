/**
 * How the tower's people live: what they earn, where they sleep, when they sleep and work, and where the
 * money goes. Everyone in the roster is accounted for: wages in, rent and spending out, savings left.
 * Housing follows wages: the poorest sleep in the hostel, then the hotel, then apartments on the
 * residential floors (8-12). Planned floors are listed here as data and open as the tower grows.
 */
import { ROSTER, staffOf, type RosterNpc } from "./roster";
import { DAILY_WAGE_FIAT } from "./economy";

export type Shift = "day" | "evening" | "night";
export type HomeKind = "hostel" | "hotel" | "apartment";

/** Fiat per day, by rank and title. Shop owners earn from their shop's profit; everyone else is paid by Pablo Corp. */
export function dailyWage(n: RosterNpc): number {
  const base = DAILY_WAGE_FIAT;
  if (n.rank === "director") return base * 12;
  if (n.rank === "division-head") return base * 6;
  if (n.rank === "owner") return base * 4;
  if (n.rank === "manager") return base * 3;
  if (n.rank === "shift-lead") return Math.round(base * 1.8);
  const t = n.title.toLowerCase();
  if (/doctor|investigator/.test(t)) return base * 3;
  if (/loan officer|engineer|systems|agent/.test(t)) return Math.round(base * 2.2);
  if (/nurse|teller|technician|electrician|operator|plumber|water tech|pump tech|responder|guard|warden/.test(t)) return Math.round(base * 1.6);
  if (/collector|builder|teacher|host|writer|stylist|barber|cook/.test(t)) return Math.round(base * 1.3);
  return Math.round(base * 1.1);
}
export const payerOf = (n: RosterNpc): "shop profit" | "Pablo Corp" => (n.rank === "owner" ? "shop profit" : "Pablo Corp");

/** Where people can live. Rent is per person per day (roommates split an apartment). */
export const HOUSING: Record<HomeKind, { landlord: string; floors: string[]; capacity: number; rentPerDay: number; label: string }> = {
  hostel: { landlord: "Hostel", floors: ["05", "14"], capacity: 240, rentPerDay: 18, label: "a hostel bed" },
  hotel: { landlord: "Hotel", floors: ["13"], capacity: 90, rentPerDay: 40, label: "a hotel room" },
  apartment: { landlord: "Pablo Corp Real Estate", floors: ["08", "09", "10", "11", "12"], capacity: 200, rentPerDay: 70, label: "an apartment" },
};
const APARTMENT_TIERS = [{ minWage: 0, rent: 70 }, { minWage: 150, rent: 110 }, { minWage: 300, rent: 190 }, { minWage: 500, rent: 320 }] as const;
const RENT_SHARE = 0.4;
/** Share of take-home money spent in the tower's shops each day. */
const SPEND_SHARE = 0.45;

export type Home = { kind: HomeKind; floorId: string; rentPerDay: number };

/** Housing by wage, with capacity: the best place they can afford (rent within 40% of wage), the frugal pick cheaper, the vain stretch. */
export function assignHomes(roster: readonly RosterNpc[] = ROSTER): Map<string, Home> {
  const used: Record<HomeKind, number> = { hostel: 0, hotel: 0, apartment: 0 };
  const homes = new Map<string, Home>();
  const richFirst = [...roster].sort((a, b) => dailyWage(b) - dailyWage(a) || (a.id < b.id ? -1 : 1));
  for (const n of richFirst) {
    const wage = dailyWage(n);
    const budget = wage * RENT_SHARE * (n.personality.traits.includes("frugal") ? 0.7 : n.personality.traits.includes("vain") ? 1.15 : 1);
    const apt = [...APARTMENT_TIERS].reverse().find((t) => wage >= t.minWage && t.rent <= budget);
    const options: { kind: HomeKind; rent: number }[] = [];
    if (apt) options.push({ kind: "apartment", rent: apt.rent });
    if (HOUSING.hotel.rentPerDay <= budget) options.push({ kind: "hotel", rent: HOUSING.hotel.rentPerDay });
    options.push({ kind: "hostel", rent: HOUSING.hostel.rentPerDay });
    const pick = options.find((o) => used[o.kind] < HOUSING[o.kind].capacity) ?? options[options.length - 1];
    const floors = HOUSING[pick.kind].floors;
    const floorId = floors[used[pick.kind] % floors.length];
    used[pick.kind]++;
    homes.set(n.id, { kind: pick.kind, floorId, rentPerDay: pick.rent });
  }
  return homes;
}

// ---------- shifts and sleep ----------
/** Units that never close: someone is always working. */
const ALWAYS_OPEN = ["lumen-care-clinic", "hostel", "corporate-security", "jail", "power-station", "water-pumping", "disaster-response", "lobby", "collections"];
const alwaysOpen = (unitId: string) => ALWAYS_OPEN.includes(unitId.replace(/^[0-9B]+[0-9]?-/, ""));
const SHIFT_HOURS: Record<Shift, [number, number]> = { day: [8, 16], evening: [16, 24], night: [0, 8] };

export function shiftOf(n: RosterNpc, roster: readonly RosterNpc[] = ROSTER): Shift {
  if (n.rank === "director" || n.rank === "division-head" || n.rank === "owner" || n.rank === "manager") return "day";
  const crew = staffOf(n.unitId, roster).filter((m) => m.rank === "shift-lead" || m.rank === "staff");
  const i = crew.findIndex((m) => m.id === n.id);
  if (alwaysOpen(n.unitId)) return (["day", "evening", "night"] as const)[i % 3];
  if (n.rank === "shift-lead") return "evening";
  return i % 2 === 0 ? "day" : "evening";
}
/** Sleep length by temperament, and when they go to bed: after work, or before it for the early shift. */
export function sleepWindow(n: RosterNpc, roster: readonly RosterNpc[] = ROSTER): { start: number; hours: number } {
  const hours = n.personality.traits.includes("restless") ? 6 : n.personality.traits.includes("dreamy") ? 9 : 8;
  const shift = shiftOf(n, roster);
  const bed = shift === "day" ? 23 : shift === "evening" ? 1 : 9;
  return { start: bed, hours };
}
export const isAsleep = (n: RosterNpc, hour: number, roster: readonly RosterNpc[] = ROSTER): boolean => {
  const { start, hours } = sleepWindow(n, roster);
  return (hour - start + 24) % 24 < hours;
};
export const isWorking = (n: RosterNpc, hour: number, roster: readonly RosterNpc[] = ROSTER): boolean => {
  const [a, b] = SHIFT_HOURS[shiftOf(n, roster)];
  return hour >= a && hour < b && !isAsleep(n, hour, roster);
};
/** Where a person is right now: in bed at home, at their post, or out in the building. */
export function whereAt(n: RosterNpc, hour: number, homes: Map<string, Home>, roster: readonly RosterNpc[] = ROSTER): { doing: "sleeping" | "working" | "free"; floorId: string } {
  if (isAsleep(n, hour, roster)) return { doing: "sleeping", floorId: homes.get(n.id)?.floorId ?? "05" };
  if (isWorking(n, hour, roster)) return { doing: "working", floorId: n.unitId.slice(0, 2) };
  return { doing: "free", floorId: homes.get(n.id)?.floorId ?? "01" };
}

// ---------- the books ----------
export type Ledger = { id: string; wage: number; rent: number; spend: number; saved: number; payer: string; home: HomeKind };
export function buildLedger(roster: readonly RosterNpc[] = ROSTER, homes = assignHomes(roster)): Ledger[] {
  return roster.map((n) => {
    const wage = dailyWage(n);
    const rent = homes.get(n.id)!.rentPerDay;
    const spend = Math.round(Math.max(0, wage - rent) * SPEND_SHARE);
    return { id: n.id, wage, rent, spend, saved: wage - rent - spend, payer: payerOf(n), home: homes.get(n.id)!.kind };
  });
}
/** The whole tower's daily money: every fiat paid in wages ends up as rent, shop spending or savings. */
export function towerBooks(roster: readonly RosterNpc[] = ROSTER) {
  const homes = assignHomes(roster);
  const rows = buildLedger(roster, homes);
  const sum = (f: (r: Ledger) => number, p?: (r: Ledger) => boolean) => rows.filter(p ?? (() => true)).reduce((s, r) => s + f(r), 0);
  const residents: Record<HomeKind, number> = { hostel: 0, hotel: 0, apartment: 0 };
  for (const r of rows) residents[r.home]++;
  return {
    people: rows.length,
    wages: sum((r) => r.wage),
    paidByPabloCorp: sum((r) => r.wage, (r) => r.payer === "Pablo Corp"),
    paidByShops: sum((r) => r.wage, (r) => r.payer === "shop profit"),
    rentToHostel: sum((r) => r.rent, (r) => r.home === "hostel"),
    rentToHotel: sum((r) => r.rent, (r) => r.home === "hotel"),
    rentToRealEstate: sum((r) => r.rent, (r) => r.home === "apartment"),
    spentInShops: sum((r) => r.spend),
    saved: sum((r) => r.saved),
    residents,
  };
}
