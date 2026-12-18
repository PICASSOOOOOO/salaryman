/**
 * Patrons (user, Dec 18: "we need patrons to come and spend money; a population 2x as large as the NPCs that live and
 * work there; they work in other buildings and live outside or some live upstairs; those locations need to be accurate
 * and live, real enough that I can go and knock on the door and say hello").
 *
 * Twice the roster, the same people every time (everything comes from the id). Each has a job in another building of
 * the city, a home (an address outside, or a residence on floors 15 to 17 of the tower), a shift, a sleep window and
 * a spending band. From those, `patronWhere` says where they are at any hour: asleep, at work, in the lobby
 * shopping, at home, or out. Upstairs homes are real suites with their name over the door; knock and whoever is home
 * answers. The money they spend in the lobby shops is the tower's patron trade (see `patronDaySpend` and
 * data/pablo-corp.ts: Pablo Corp owns the land, so it takes rent on every till).
 *
 * Building and street names are working names; the user can rename any of them.
 */
import { FAMILY, GIVEN, ROSTER, faceFor, personalityFor, type RosterNpc, type Unit } from "./roster";

export type PatronHome = { kind: "outside"; address: string } | { kind: "upstairs"; floorId: string };
export type Patron = RosterNpc & {
  workplace: string;
  job: string;
  home: PatronHome;
  /** 1 thrifty, 2 ordinary, 3 well paid: how much they spend on a visit. */
  band: 1 | 2 | 3;
  /** Hours they are at work [start, end); end may pass midnight (end > 24). */
  shift: [number, number];
  /** Works Monday to Friday (true) or every day but one (false). */
  weekdays: boolean;
};

const unit = (seed: string) => {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
};
const pick = <T,>(list: readonly T[], seed: string): T => list[Math.floor(unit(seed) * list.length)];

/** The other buildings of the city and what people do there (working names). */
export const WORKPLACES: ReadonlyArray<{ name: string; jobs: readonly string[] }> = [
  { name: "MERIDIAN TOWER", jobs: ["Accountant", "Paralegal", "Analyst", "Office Manager", "Underwriter"] },
  { name: "GLASSWORKS PLAZA", jobs: ["Architect", "Draftsman", "Glazier", "Site Manager"] },
  { name: "KESTREL GENERAL HOSPITAL", jobs: ["Nurse", "Orderly", "Lab Technician", "Paramedic", "Night Doctor"] },
  { name: "PORT ASH EXCHANGE", jobs: ["Trader", "Clerk", "Broker", "Runner"] },
  { name: "LOW CITY MARKETS", jobs: ["Stallholder", "Butcher", "Fishmonger", "Porter"] },
  { name: "NORTH LINE TRANSIT", jobs: ["Train Driver", "Ticket Clerk", "Signal Engineer", "Station Guard"] },
  { name: "HALCYON CALL CENTER", jobs: ["Call Agent", "Team Lead", "Night Operator"] },
  { name: "SALT STREET MILLS", jobs: ["Machinist", "Loom Tender", "Foreman", "Dyer"] },
  { name: "CITY HALL ANNEX", jobs: ["Records Clerk", "Inspector", "Permit Officer"] },
  { name: "THE ARCADE", jobs: ["Cook", "Bartender", "Cashier", "Projectionist"] },
  { name: "LANTERN SCHOOL", jobs: ["Teacher", "Janitor", "Librarian"] },
  { name: "VERDANT ROOF FARMS", jobs: ["Grower", "Beekeeper", "Packer"] },
];
const STREETS = ["Kettle Street", "Cinder Lane", "Harbor Row", "Lantern Way", "Copper Street", "Orchard Road", "Mill Lane", "Signal Street", "Rook Avenue", "Ash Court", "Gantry Road", "Verdigris Street"];
const DISTRICTS = ["THE FLATS", "OLD TOWN", "HARBORSIDE", "NORTH LINE", "MILL QUARTER", "GREEN TERRACES"];

/** The floors where patrons rent homes in the tower. */
export const PATRON_FLOORS = ["15", "16", "17"] as const;
export const PATRON_COUNT = ROSTER.length * 2;
/** About one patron in eight lives upstairs. */
const UPSTAIRS_SHARE = 0.125;

const OUTSIDE_UNIT: Unit = { id: "outside", name: "outside", kind: "office", where: "outside", staff: [], owner: false };

function buildPatrons(): Patron[] {
  const taken = new Set(ROSTER.map((n) => n.name));
  const out: Patron[] = [];
  for (let i = 0; i < PATRON_COUNT; i += 1) {
    const id = `patron-${String(i + 1).padStart(4, "0")}`;
    let name = id;
    for (let k = 0; k < 400; k += 1) {
      const n = `${pick(GIVEN, `${id}:g:${k}`)} ${pick(FAMILY, `${id}:f:${k}`)}`;
      if (!taken.has(n)) { name = n; break; }
    }
    taken.add(name);
    const wp = pick(WORKPLACES, `${id}:work`);
    const job = pick(wp.jobs, `${id}:job`);
    const s = unit(`${id}:shift`);
    const start = s < 0.7 ? 8 + Math.floor(unit(`${id}:st`) * 3) : s < 0.9 ? 14 : 22;
    const band = (unit(`${id}:band`) < 0.3 ? 1 : unit(`${id}:band`) < 0.85 ? 2 : 3) as 1 | 2 | 3;
    const upstairs = unit(`${id}:home`) < UPSTAIRS_SHARE;
    const home: PatronHome = upstairs
      ? { kind: "upstairs", floorId: PATRON_FLOORS[Math.floor(unit(`${id}:floor`) * PATRON_FLOORS.length)] }
      : { kind: "outside", address: `${1 + Math.floor(unit(`${id}:no`) * 180)} ${pick(STREETS, `${id}:street`).toUpperCase()}, ${pick(DISTRICTS, `${id}:district`)}` };
    const personality = personalityFor(id);
    out.push({
      id, name, rank: "staff", title: job, unitId: `outside:${wp.name}`, unitName: wp.name, employer: wp.name, reportsTo: null,
      personality, backstory: `${name.split(" ")[0]} works as ${/^[AEIOU]/i.test(job) ? "an" : "a"} ${job.toLowerCase()} at ${wp.name} and ${upstairs ? `rents a home on floor ${home.kind === "upstairs" ? home.floorId : ""} of the tower` : `lives at ${home.kind === "outside" ? home.address : ""}`}. They come to the lobby for ${pick(["the noodles", "a drink after work", "the bank", "a haircut", "the cheap coffee", "the company", "whatever is on sale"], `${id}:why`)}.`,
      face: { ...faceFor(id, OUTSIDE_UNIT, "staff"), outfit: pick(["#3e5068", "#5a4636", "#2e3a2e", "#6a2e3a", "#2a2a36", "#7a6a50"], `${id}:coat`) },
      aiGroup: i % 12, goal: "Spend a little, rest a little, go home.",
      workplace: wp.name, job, home, band, shift: [start, start + 8], weekdays: unit(`${id}:week`) < 0.7,
    });
  }
  return out;
}

export const PATRONS: readonly Patron[] = buildPatrons();
const BY_ID = new Map(PATRONS.map((p) => [p.id, p]));
export const patronById = (id: string) => BY_ID.get(id);
export const isPatronId = (id: string) => id.startsWith("patron-");

const inWindow = (hour: number, a: number, b: number) => (b > 24 ? hour >= a || hour < b - 24 : hour >= a && hour < b);
/** A day the patron does not work: weekends for weekday workers, one day a week (by id) for the rest. */
export function dayOff(p: Patron, date: Date): boolean {
  const dow = date.getDay();
  return p.weekdays ? dow === 0 || dow === 6 : dow === Math.floor(unit(`${p.id}:off`) * 7);
}
export const isAsleepP = (p: Patron, hour: number) => inWindow(hour, (p.shift[0] - 9 + 24) % 24, ((p.shift[0] - 9 + 24) % 24) + 7);

export type PatronWhere = "asleep" | "work" | "lobby" | "home" | "out";
/**
 * Where a patron is this hour. Lobby visits: an hour at lunch now and then, one or two hours after work most days,
 * and a long afternoon on days off. Same answer for every player at the same hour.
 */
export function patronWhere(p: Patron, date: Date): PatronWhere {
  const hour = date.getHours();
  const off = dayOff(p, date);
  if (isAsleepP(p, hour)) return "asleep";
  if (!off && inWindow(hour, p.shift[0], p.shift[1])) {
    const lunch = (p.shift[0] + 4) % 24;
    if (hour === lunch && unit(`${p.id}:${date.toDateString()}:lunch`) < 0.25) return "lobby";
    return "work";
  }
  const end = p.shift[1] % 24;
  const day = date.toDateString();
  if (!off) {
    const after = (hour - end + 24) % 24;
    const stay = 1 + Math.floor(unit(`${p.id}:${day}:stay`) * 2);
    if (after < stay && unit(`${p.id}:${day}:after`) < 0.45) return "lobby";
  } else if (hour >= 11 && hour < 19) {
    const from = 11 + Math.floor(unit(`${p.id}:${day}:from`) * 5);
    if (hour >= from && hour < from + 2 && unit(`${p.id}:${day}:outing`) < 0.4) return "lobby";
  }
  return p.home.kind === "upstairs" ? "home" : "out";
}

/** Patrons in the lobby this hour (the walkers are capped; the rest are counted in the books). */
export const patronsInLobby = (date: Date, cap = 40): Patron[] =>
  PATRONS.filter((p) => patronWhere(p, date) === "lobby").sort((a, b) => unit(`${a.id}:${date.getHours()}`) - unit(`${b.id}:${date.getHours()}`)).slice(0, cap);

/** What one visit spends across the lobby's tills (two shops, by band). */
export const VISIT_SPEND = { 1: 45, 2: 90, 3: 220 } as const;

let spendCache: { key: string; value: number } | null = null;
/** A typical day's patron spending (five weekdays and two days off averaged), before the price level. */
export function patronDaySpend(): number {
  if (spendCache) return spendCache.value;
  let total = 0;
  const base = new Date(2026, 11, 14); // a Monday
  for (let d = 0; d < 7; d += 1) {
    for (let h = 0; h < 24; h += 1) {
      const date = new Date(base.getFullYear(), base.getMonth(), base.getDate() + d, h, 30);
      for (const p of PATRONS) if (patronWhere(p, date) === "lobby") total += VISIT_SPEND[p.band];
    }
  }
  const value = Math.round(total / 7);
  spendCache = { key: "week", value };
  return value;
}

export const upstairsPatrons = (floorId: string) => PATRONS.filter((p) => p.home.kind === "upstairs" && p.home.floorId === floorId);
/** Where they live, said out loud. */
export const homeLine = (p: Patron, residence?: string) => (p.home.kind === "upstairs" ? `Up on ${p.home.floorId}${residence ? `, the ${residence}` : ""}. Knock any time.` : `${p.home.address}. Long walk, but the noodles are worth it.`);
