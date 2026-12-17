/**
 * Shipments and outsiders at the B1 dock (user, Dec 17): the building gets its supplies first, through the dock.
 * Trucks from outside back into the bays on the real clock, unload and leave; their drivers and a few permitted
 * visitors come in through the DOCK GATE. Outsiders bring tales from the world outside, and some of them have tails
 * (people from out there who came out a little different). Everything is a pure function of the clock, so every
 * player in a city sees the same trucks, the same faces and hears the same tales. Carrier, place and product names
 * are working names: the user can rename any of them.
 */
import { BAYS } from "./dock";

export type Cargo = "food" | "drink" | "goods" | "materials" | "fuel" | "furniture";
export type Carrier = { name: string; cargo: Cargo; what: string };

export const CARRIERS: readonly Carrier[] = [
  { name: "SALTLINE FREIGHT", cargo: "food", what: "fish on ice, rice and noodles for the kitchens" },
  { name: "ORCHARD BELT PRODUCE", cargo: "food", what: "fruit, greens and mangoes for the juice presses" },
  { name: "CLEARLINE BOTTLING", cargo: "drink", what: "bottled water, cola and canned coffee" },
  { name: "RUST COAST HAULAGE", cargo: "materials", what: "steel, wire, glass and paint for the crews" },
  { name: "MERIDIAN GOODS", cargo: "goods", what: "electronics, tools, books and the shops' small stock" },
  { name: "HAUS NOIR LOGISTICS", cargo: "furniture", what: "desks, sofas and lamps for the City Warehouse" },
  { name: "GRIDLINE FUEL", cargo: "fuel", what: "diesel for the B1 generators" },
  { name: "GREENWAY COOPERATIVE", cargo: "food", what: "eggs, tea and bread from the farms past the hills" },
];

export const ORIGINS = ["the Outer Lands", "Saltmarsh", "the Orchard Belt", "the Rust Coast", "the Flats", "Glasshouse Valley", "the Reclamation Works", "Port Ash"] as const;

const FIRST = ["Ivo", "Sena", "Tamsin", "Rook", "Odette", "Barlow", "Kesh", "Lumi", "Pell", "Dara", "Fitz", "Noor", "Calder", "Wren", "Juno", "Esko", "Halle", "Marek", "Suki", "Toma"];
const LAST = ["Marsh", "Calloway", "Reyes", "Okafor", "Lindqvist", "Brandt", "Ashby", "Moreau", "Kato", "Vance", "Hale", "Strand", "Oyelaran", "Petrov", "Dunmore", "Quill"];

export type OutsiderRole = "DRIVER" | "TRADER" | "COURIER" | "INSPECTOR" | "KIN VISITING" | "JOURNALIST";
export type Outsider = {
  id: string;
  name: string;
  role: OutsiderRole;
  from: (typeof ORIGINS)[number];
  /** Born near the reclamation works or the wild places: they came out with a tail. */
  tail: boolean;
  /** Tale index (TALES) and a lockdown rumor index (LOCKDOWN). */
  tale: number;
  rumor: number;
  /** Real time they come in through the gate and leave again. */
  inAt: number;
  outAt: number;
  /** The bay a driver stands by. */
  bay?: number;
};

export type Truck = { id: string; bay: number; carrier: Carrier; from: (typeof ORIGINS)[number]; arrive: number; leave: number; driver: Outsider };

const HOUR = 3_600_000, MIN = 60_000;

function rand(seed: number): number {
  let x = Math.imul(seed ^ 0x2545f491, 0x9e3779b1);
  x ^= x >>> 15; x = Math.imul(x, 0x85ebca77); x ^= x >>> 13;
  return (x >>> 0) / 4294967296;
}
const pick = <T,>(xs: readonly T[], r: number): T => xs[Math.floor(r * xs.length) % xs.length];

function outsider(seed: number, role: OutsiderRole, inAt: number, outAt: number, bay?: number): Outsider {
  const tail = rand(seed + 4) < 0.28;
  return {
    id: `outsider-${tail ? "t-" : ""}${seed >>> 0}`,
    name: `${pick(FIRST, rand(seed + 1))} ${pick(LAST, rand(seed + 2))}`,
    role,
    from: pick(ORIGINS, rand(seed + 3)),
    tail,
    tale: Math.floor(rand(seed + 5) * TALES.length),
    rumor: Math.floor(rand(seed + 6) * LOCKDOWN.length),
    inAt, outAt, bay,
  };
}

/** Fewer trucks in the small hours, most in the morning when the shops stock up. */
function trucksInHour(h: number): number {
  const local = ((h % 24) + 24) % 24;
  const r = rand(h * 31 + 7);
  if (local < 5) return r < 0.5 ? 1 : 0;
  if (local < 11) return 3 + (r < 0.4 ? 1 : 0);
  return 2 + (r < 0.3 ? 1 : 0);
}

/** The trucks booked for one real hour (hour index from the epoch): bay, carrier, arrival and departure. */
export function trucksForHour(h: number): Truck[] {
  const n = trucksInHour(h);
  const bays = [0, 1, 2, 3].sort((a, b) => rand(h * 13 + a) - rand(h * 13 + b));
  const out: Truck[] = [];
  for (let k = 0; k < n; k++) {
    const seed = h * 97 + k * 11;
    // each bay is used once an hour at most, in its own quarter, so the trucks never stand in each other's way
    const bay = bays[k];
    const arrive = h * HOUR + (bay * 15 + Math.floor(rand(seed) * 4)) * MIN;
    const leave = arrive + (9 + Math.floor(rand(seed + 1) * 4)) * MIN;
    const carrier = pick(CARRIERS, rand(seed + 2));
    const driver = outsider(seed, "DRIVER", arrive, leave, bay);
    out.push({ id: `truck-${h}-${bay}`, bay, carrier, from: driver.from, arrive, leave, driver });
  }
  return out;
}

/** Trucks standing in the bays right now. */
export function trucksAt(now: number): Truck[] {
  const h = Math.floor(now / HOUR);
  return [...trucksForHour(h - 1), ...trucksForHour(h)].filter((t) => now >= t.arrive && now < t.leave && t.bay < BAYS.length);
}

/** Permitted visitors in an hour: traders, couriers, inspectors, family visiting, now and then a journalist. */
export function visitorsForHour(h: number): Outsider[] {
  const local = ((h % 24) + 24) % 24;
  if (local < 6 || local > 21) return [];
  const n = 1 + Math.floor(rand(h * 41 + 3) * 3);
  const roles: OutsiderRole[] = ["TRADER", "COURIER", "INSPECTOR", "KIN VISITING", "TRADER", "JOURNALIST"];
  return Array.from({ length: n }, (_, k) => {
    const seed = h * 131 + k * 17 + 5;
    const inAt = h * HOUR + Math.floor(rand(seed + 9) * 40) * MIN;
    return outsider(seed, pick(roles, rand(seed + 8)), inAt, inAt + (25 + Math.floor(rand(seed + 10) * 20)) * MIN);
  });
}

/** Everyone from outside on the dock right now: the drivers by their trucks and the visitors inside the gate. */
export function outsidersAt(now: number): Outsider[] {
  const h = Math.floor(now / HOUR);
  const drivers = trucksAt(now).map((t) => t.driver);
  const visitors = [...visitorsForHour(h - 1), ...visitorsForHour(h)].filter((v) => now >= v.inAt && now < v.outAt);
  return [...drivers, ...visitors];
}

export type BoardRow = { time: number; carrier: string; cargo: string; from: string; bay: number; status: "DUE" | "AT THE DOCK" | "GONE" };
/** The dock board: the last few trucks and the next few, in time order. */
export function dockBoard(now: number, before = 4, after = 5): BoardRow[] {
  const h = Math.floor(now / HOUR);
  const all = [h - 2, h - 1, h, h + 1, h + 2].flatMap(trucksForHour).sort((a, b) => a.arrive - b.arrive);
  const past = all.filter((t) => t.leave <= now).slice(-before);
  const live = all.filter((t) => t.arrive <= now && t.leave > now);
  const next = all.filter((t) => t.arrive > now).slice(0, after);
  return [...past, ...live, ...next].map((t) => ({ time: t.arrive, carrier: t.carrier.name, cargo: t.carrier.cargo.toUpperCase(), from: t.from.toUpperCase(), bay: t.bay + 1, status: t.leave <= now ? "GONE" : t.arrive <= now ? "AT THE DOCK" : "DUE" }));
}

/** Trucks that have unloaded today (local day from midnight): what the shops are selling came in on these. */
export function trucksToday(now: number, tzOffsetMin = new Date(now).getTimezoneOffset()): number {
  const local = now - tzOffsetMin * MIN;
  const start = Math.floor(local / (24 * HOUR)) * 24 * HOUR + tzOffsetMin * MIN;
  let n = 0;
  for (let h = Math.floor(start / HOUR); h <= Math.floor(now / HOUR); h++) n += trucksForHour(h).filter((t) => t.leave <= now && t.leave >= start).length;
  return n;
}

/** Tales from outside: news and rumor. Some are true. The people inside mostly do not want to hear them. */
export const TALES: readonly string[] = [
  "Out in {from} they line up to thank Pablo. Bread trucks with his face painted on the side. Nobody asks where the money comes from.",
  "I saw a clinic in the Flats taking replicant hearts out of a cold truck like fish. For rich men's chests, they said. Paid in cash.",
  "Replicants down at Port Ash stopped working for a whole day. They just stood there. The whole port went quiet, and nobody on the news said a word.",
  "They sell replicant eyes at the night market. Clear as glass. Guaranteed to outlive you. The seller wouldn't say where they came from.",
  "There is green coming back on the hills past {from}. Orchards, solar farms, clean water. Nobody has told the city.",
  "Pablo's people bought the water rights in {from}. Everybody calls it a gift. My grandmother calls it a leash.",
  "A great family owns every dock between here and {from}. They have never set foot on one. Their children have never worked a day.",
  "Somebody is paying good money for replicant parts. Hands, mostly. Steady hands. The kind that never shake on a scalpel.",
  "Out there they say this tower is the safest place in the world. In here, you all look scared.",
  "A replicant pulled three kids out of the river at {from} last month. The paper said a passerby did it. I was there. It was a replicant.",
  "The sun is out where I come from. Every day. You people should see it sometime.",
  "They put a statue of Pablo up in the square at {from}. Arms wide open, like he is giving you something. Someone keeps painting the hands red.",
  "My cousin works the parts line in the Reclamation Works. She says the replicants on the table know what is happening. They don't scream. That is the worst of it.",
  "Prices went up again out there. They say it is the lockdown. The lockdown is in here, not out there.",
  "There's a word going round the truck stops: free. Just the one word, painted on the backs of trucks. Replicant drivers, mostly.",
  "I carry what your shops sell. Every bottle of water in this building came through that gate on somebody's back.",
];

/** What outsiders say about the lockdown. */
export const LOCKDOWN: readonly string[] = [
  "Lockdown? Out on the roads there's no lockdown. The roads are open. Make of that what you will.",
  "They told us it was a sickness at first. Then it was riots. Now nobody remembers what it was for. The permits still cost the same.",
  "The police at the checkpoints work for the same people who own this tower. Ask yourself who the lockdown keeps in.",
  "It keeps the trouble out, they say. Funny. The trouble I saw was all going in.",
  "There's a lockdown when it suits somebody. Right now it suits somebody a great deal.",
];

/** What someone with a tail says when you ask about it. */
export const TAIL_LINES: readonly string[] = [
  "Grew up downwind of the Reclamation Works. Half of us came out a little different. Don't stare, it's rude.",
  "It helps with balance on the back of a truck. And it tells me when it's going to rain. Better than the radio.",
  "In here they look at it like I'm a machine. Out there nobody blinks. You get used to the looks. Mostly.",
  "My mother had one. Her mother too. We didn't come from a lab, if that's what you are wondering.",
];

const fill = (s: string, o: Outsider) => s.replace(/\{from\}/g, o.from);
export const taleOf = (o: Outsider) => fill(TALES[o.tale % TALES.length], o);
export const rumorOf = (o: Outsider) => LOCKDOWN[o.rumor % LOCKDOWN.length];
export const tailLineOf = (o: Outsider) => TAIL_LINES[(o.tale + o.rumor) % TAIL_LINES.length];

/** The first thing they say, by what they came for. */
export function greetOf(o: Outsider, truck?: Truck): string {
  switch (o.role) {
    case "DRIVER": return `Bay ${(o.bay ?? 0) + 1}, ${truck?.carrier.name ?? "out of town"}. Twelve minutes to unload and I'm back on the road. Make it quick.`;
    case "TRADER": return "Permit's good till the hour's out. I buy what the tower throws away and sell what it can't get. What are you after?";
    case "COURIER": return "Parcels for the upper floors. They don't let me past B1, so your people carry them up. Nice basement, by the way.";
    case "INSPECTOR": return "City inspection. Fire doors, generators, the books. Don't worry, nobody ever fails.";
    case "KIN VISITING": return "My sister works up there. One visit a month, a permit, a search, and they still only let us meet down here.";
    case "JOURNALIST": return "Press permit. Very limited. They walked me straight down here and told me where not to point the camera.";
  }
}
