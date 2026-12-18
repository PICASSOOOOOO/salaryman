/**
 * The whole tower's workforce. Every shop, service, basement department, the lift crew and the lobby
 * has a manager, a shift lead and staff. Shops also have an on-site owner at key hours (owners, managers
 * and shift leads are separate people). Everyone is a Pablo Corp bot with a face, clothes, a personality
 * and a backstory, generated deterministically from their post so the same person is always the same person.
 * The game's AI budget is split across them in groups so only one group thinks per tick.
 */
import type { PortraitSpec } from "./portraits";
import { SHADOW_TOWER } from "./shadow-tower";
import { PUBLIC_EMPLOYER } from "./npc-jobs";

export type Rank = "director" | "division-head" | "owner" | "manager" | "shift-lead" | "staff";
export type Unit = { id: string; name: string; kind: "shop" | "service" | "office" | "department" | "crew" | "lobby"; where: string; staff: { title: string; count: number }[]; owner: boolean };
export type Personality = { traits: [string, string, string]; temper: "calm" | "warm" | "brisk" | "dry" | "anxious" | "stern"; voiceMood: "neutral" | "happy" | "stressed" | "tired" | "angry" };
export type RosterNpc = {
  id: string;
  name: string;
  rank: Rank;
  title: string;
  unitId: string;
  unitName: string;
  employer: string;
  reportsTo: string | null;
  personality: Personality;
  backstory: string;
  face: PortraitSpec;
  /** AI group: only this group thinks on a given tick. */
  aiGroup: number;
  goal: string;
};

function unit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const pick = <T,>(list: readonly T[], seed: string): T => list[Math.floor(unit(seed) * list.length)];

// ---------- the units ----------
const SHOP_STAFF = [{ title: "Clerk", count: 2 }];
const SERVICE_STAFF = [{ title: "Attendant", count: 2 }];
const EXTRA: Record<string, { title: string; count: number }[]> = {
  "lumen-care-clinic": [{ title: "Doctor", count: 3 }, { title: "Nurse", count: 3 }],
  "banco-ombra": [{ title: "Teller", count: 3 }, { title: "Loan Officer", count: 1 }],
  "hostel": [{ title: "Night Desk", count: 2 }, { title: "Housekeeper", count: 2 }],
  "school": [{ title: "Teacher", count: 3 }],
  "restaurant": [{ title: "Cook", count: 3 }, { title: "Server", count: 3 }],
  "cafe": [{ title: "Barista", count: 2 }],
  "salon": [{ title: "Stylist", count: 2 }],
  "barber": [{ title: "Barber", count: 2 }],
  "radio": [{ title: "Host", count: 2 }, { title: "News Writer", count: 1 }],
  "music-studio": [{ title: "Engineer", count: 2 }],
  "pablo-corp-real-estate": [{ title: "Agent", count: 3 }],
  "mender-9-terminal-works": [{ title: "Technician", count: 3 }],
};

const DEPT_SIZE: Record<string, { title: string; count: number }[]> = {
  "Collections": [{ title: "Collector", count: 5 }],
  "Corporate Security": [{ title: "Guard", count: 5 }, { title: "Investigator", count: 2 }],
  "Jail": [{ title: "Warden", count: 3 }],
  "Disaster Response": [{ title: "Responder", count: 4 }, { title: "Maintenance", count: 2 }],
  "Power": [{ title: "Electrician", count: 3 }],
  "Power Station": [{ title: "Operator", count: 3 }],
  "Water": [{ title: "Water Tech", count: 3 }],
  "Water Pumping": [{ title: "Pump Tech", count: 3 }],
  "Plumbing Department": [{ title: "Plumber", count: 3 }],
  "Construction": [{ title: "Builder", count: 4 }],
  "Shipping": [{ title: "Loader", count: 3 }],
  "Trash": [{ title: "Collector", count: 3 }],
};

export function buildUnits(): Unit[] {
  const units: Unit[] = [];
  for (const b of SHADOW_TOWER.businesses) {
    const slug = b.id.slice(3);
    const extra = EXTRA[slug];
    units.push({
      id: b.id,
      name: b.name,
      kind: b.type,
      where: `Floor ${b.slotId.slice(0, 2)}`,
      staff: extra ?? (b.type === "shop" ? SHOP_STAFF : SERVICE_STAFF),
      owner: b.type === "shop",
    });
  }
  for (const bs of SHADOW_TOWER.basements) {
    for (const d of bs.departments) {
      units.push({ id: `${bs.id}-${d.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`, name: d, kind: "department", where: bs.id, staff: DEPT_SIZE[d] ?? [{ title: "Worker", count: 2 }], owner: false });
    }
  }
  units.push({ id: "lobby", name: "Lobby Desk", kind: "lobby", where: "Floor 1", staff: [{ title: "Receptionist", count: 1 }, { title: "Security", count: 2 }], owner: false });
  units.push({ id: "lift-crew", name: "Lift Crew", kind: "crew", where: "Floor 1", staff: [{ title: "Lift Crew", count: 2 }], owner: false });
  units.push({ id: "systems", name: "Systems", kind: "crew", where: "Floor 1", staff: [{ title: "Systems", count: 2 }], owner: false });
  return units;
}

// ---------- faces and clothes ----------
const SKIN = ["#f0c8a8", "#dcae8c", "#d5a585", "#c79a76", "#b88660", "#a06e4a", "#8a5a3c", "#6e4630", "#5a3826", "#e8b898"];
const HAIR = ["#1a1a1a", "#3a2a20", "#5a3a28", "#8a5a30", "#b07a52", "#a89478", "#8a8a9a", "#d8d8d8", "#7a7aa0", "#a03030", "#2a4a6a", "#3a6a4a"];
const STYLES = ["bob", "crop", "slick", "none"] as const;
const ACCS = ["none", "none", "glasses", "cap", "hardhat"] as const;
const SHIRTS = ["#f0f0f0", "#e6e0d0", "#c9d2b8", "#6a7fb8", "#e8d9a0", "#7ad0e0", "#f0c8c8", "#b8a8d8"];
const TIES = ["#ff7a59", "#8a4a4a", "#ffb347", "#3a7a5a", "#7a3a8a", undefined, undefined] as const;
const ACC_COLOR = ["#26407a", "#f0b020", "#9ad8ff", "#c8c8d0", "#d86a4a"];
/** A uniform colour per kind of post, so you can tell a guard from a clerk by the clothes. */
const UNIFORM: Record<Unit["kind"], string> = { shop: "#7a3a8a", service: "#1a8d98", office: "#3e5068", department: "#e0782a", crew: "#e0782a", lobby: "#3558a8" };

export function faceFor(id: string, u: Unit, rank: Rank): PortraitSpec {
  // hats belong to crews (hard hats) and the lobby (caps); shops and services go bareheaded, some in glasses
  const accessory = u.kind === "department" || u.kind === "crew" ? (unit(`${id}:acc`) < 0.5 ? "hardhat" : "none")
    : u.kind === "lobby" ? pick(ACCS.filter((a) => a !== "hardhat"), `${id}:acc`)
    : pick(["none", "none", "glasses"] as const, `${id}:acc`);
  const mix = Math.floor(unit(`${id}:mix`) * 6);
  const base = UNIFORM[u.kind];
  // the trade shows in the clothes: white coats at the clinic and pharmacy, the house color elsewhere
  const medical = /clinic|pharmacy/i.test(u.name);
  const outfit = rank === "owner" || rank === "director" ? "#1a1a24" : medical ? "#e8eef0" : mix === 0 ? "#3e5068" : base;
  return {
    skin: pick(SKIN, `${id}:skin`),
    hair: pick(HAIR, `${id}:hair`),
    hairStyle: pick(STYLES, `${id}:style`),
    outfit,
    shirt: pick(SHIRTS, `${id}:shirt`),
    tie: rank === "staff" && u.kind !== "office" ? undefined : pick(TIES, `${id}:tie`),
    accessory,
    accessoryColor: accessory === "none" ? undefined : pick(ACC_COLOR, `${id}:accc`),
    seed: unit(`${id}:bones`),
  };
}

// ---------- names, personality, backstory ----------
export const GIVEN = ["Noor", "Teo", "Ada", "Jun", "Lena", "Omar", "Priya", "Mateo", "Sana", "Kofi", "Ines", "Rafa", "Mira", "Dax", "Yuki", "Bao", "Selin", "Idris", "Wren", "Tomas", "Hana", "Lior", "Zola", "Emeka", "Petra", "Ravi", "Sol", "Anika", "Cruz", "Dara", "Elio", "Fenna", "Gus", "Hugo", "Isla", "Jovan", "Kemi", "Luca", "Mabel", "Nico", "Odile", "Pavel", "Quinn", "Rosa", "Sven", "Tala", "Uma", "Viet", "Willa", "Xavi", "Yara", "Zane"];
export const FAMILY = ["Vale", "Ruiz", "Okoye", "Lindqvist", "Tran", "Haddad", "Moreau", "Silva", "Ito", "Brandt", "Kaur", "Novak", "Adeyemi", "Fischer", "Castillo", "Nguyen", "Park", "Rossi", "Sato", "Mbeki", "Duarte", "Kovacs", "Aydin", "Larsen", "Bello", "Chen", "Dube", "Ebert", "Farah", "Greco", "Hale", "Iyer", "Jansen", "Khan", "Lopes", "Mori", "Nasser", "Orlov", "Pham", "Quist"];
const TRAITS = ["patient", "blunt", "curious", "superstitious", "frugal", "vain", "loyal", "restless", "gossipy", "meticulous", "dreamy", "competitive", "kind", "suspicious", "playful", "stubborn", "nostalgic", "ambitious", "shy", "generous", "sarcastic", "orderly", "reckless", "wry"];
const TEMPERS: Personality["temper"][] = ["calm", "warm", "brisk", "dry", "anxious", "stern"];
const MOOD_OF: Record<Personality["temper"], Personality["voiceMood"]> = { calm: "neutral", warm: "happy", brisk: "neutral", dry: "tired", anxious: "stressed", stern: "angry" };
const HOMES = ["a river barge", "the old tram depot", "a fishing village", "the east districts", "a night-market stall", "a rooftop garden co-op", "a drowned suburb", "a lighthouse town", "a sprawling relocation block", "a hill terrace farm"];
const BEFORE = ["ran a stall", "drove a delivery moped", "taught evening classes", "worked the docks", "repaired radios", "cleaned offices at night", "sold tickets", "kept a tea house", "wired lamps", "stacked crates"];
const WHY = ["a debt that would not close", "a promise to a sister", "a rumour of steady pay", "a bad winter", "a broken contract", "the lights on the tower at night", "a wager lost", "a job offer slipped under a door"];
const WANT = ["a bed of their own", "to be promoted off the floor", "to pay off Banco Ombra", "to open a stall in the basement yard", "to find the person who left them a note", "a quiet corner to read", "to see the roof", "to be remembered by name"];

const used = new Set<string>();
function uniqueName(id: string): string {
  for (let i = 0; i < 400; i++) {
    const n = `${pick(GIVEN, `${id}:g:${i}`)} ${pick(FAMILY, `${id}:f:${i}`)}`;
    if (!used.has(n)) { used.add(n); return n; }
  }
  throw new Error("out of names");
}

export function personalityFor(id: string): Personality {
  const pool = [...TRAITS];
  const t: string[] = [];
  for (let i = 0; i < 3; i++) t.push(pool.splice(Math.floor(unit(`${id}:t${i}`) * pool.length), 1)[0]);
  const temper = pick(TEMPERS, `${id}:temper`);
  return { traits: t as Personality["traits"], temper, voiceMood: MOOD_OF[temper] };
}
function backstoryFor(id: string, name: string, title: string, u: Unit): string {
  const first = name.split(" ")[0];
  return `${first} came from ${pick(HOMES, `${id}:home`)}, where they ${pick(BEFORE, `${id}:before`)}. They took the ${title.toLowerCase()} post at ${u.name} because of ${pick(WHY, `${id}:why`)}, and they still want ${pick(WANT, `${id}:want`)}.`;
}
const GOAL: Record<Rank, string> = {
  "division-head": "Oversee every unit in the division, set its budget and settle what managers cannot.",
  director: "Keep every department running and the building solvent.",
  owner: "Keep the shop open and profitable; be on the floor at key hours.",
  manager: "Run the unit: schedule shifts, keep stock and settle disputes.",
  "shift-lead": "Run the current shift and escalate problems to the manager.",
  staff: "Do the daily duty and stay out of trouble.",
};

/** The divisions under the Building Director: a property manager per floor, and one head per basement group. */
function divisionOf(u: Unit): string {
  if (u.kind === "lobby" || u.kind === "crew") return "lobby";
  if (u.kind === "department") return u.where === "B2" ? "security" : "operations";
  return `floor-${u.where.slice(-2)}`;
}
function divisions(units: Unit[]): { id: string; name: string }[] {
  const names: Record<string, string> = { lobby: "Lobby and Systems", security: "Security and Collections", operations: "Building Operations" };
  const ids = [...new Set(units.map(divisionOf))];
  return ids.map((id) => ({ id, name: names[id] ?? `Floor ${id.slice(-2)} Property` }));
}

/** AI groups: the roster is dealt into this many groups; each tick only one group thinks. */
export const AI_GROUPS = 12;

export function buildRoster(): RosterNpc[] {
  used.clear();
  const units = buildUnits();
  const out: RosterNpc[] = [];
  const add = (u: Unit, rank: Rank, title: string, n: number, reportsTo: string | null): RosterNpc => {
    const id = `npc:${u.id}:${rank === "staff" ? `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}-${n}` : rank}`;
    const name = uniqueName(id);
    const npc: RosterNpc = {
      id, name, rank, title, unitId: u.id, unitName: u.name, employer: PUBLIC_EMPLOYER, reportsTo,
      personality: personalityFor(id), backstory: backstoryFor(id, name, title, u), face: faceFor(id, u, rank),
      aiGroup: 0, goal: GOAL[rank],
    };
    out.push(npc);
    return npc;
  };
  const director = add({ id: "tower", name: "Shadow Tower", kind: "office", where: "Floor 1", staff: [], owner: false }, "director", "Building Director", 0, null);
  // the chain of command: Director > division heads > unit managers > shift leads > staff (shop owners sit beside their manager)
  const heads = new Map<string, RosterNpc>();
  for (const d of divisions(units)) heads.set(d.id, add({ id: `division-${d.id}`, name: d.name, kind: "office", where: d.name, staff: [], owner: false }, "division-head", `${d.name} Head`, 0, director.id));
  for (const u of units) {
    const head = heads.get(divisionOf(u))!;
    const owner = u.owner ? add(u, "owner", `${u.name} Owner`, 0, head.id) : null;
    const manager = add(u, "manager", `${u.name} Manager`, 0, owner ? owner.id : head.id);
    const lead = add(u, "shift-lead", "Shift Lead", 0, manager.id);
    for (const s of u.staff) for (let i = 1; i <= s.count; i++) add(u, "staff", s.title, i, lead.id);
  }
  out.forEach((n, i) => { n.aiGroup = i % AI_GROUPS; });
  return out;
}

export const ROSTER: readonly RosterNpc[] = buildRoster();
const ROSTER_NAMES = new Set(ROSTER.map((n) => n.name));
/** Same people every time: a hire's name depends only on their id, and never repeats a name in the original roster. */
function hireName(id: string): string {
  for (let i = 0; i < 400; i++) {
    const n = `${pick(GIVEN, `${id}:g:${i}`)} ${pick(FAMILY, `${id}:f:${i}`)}`;
    if (!ROSTER_NAMES.has(n)) return n;
  }
  return id;
}

/** Head count by rank and by kind of unit. */
export function headCount(roster: readonly RosterNpc[] = ROSTER) {
  const byRank: Record<string, number> = {};
  for (const n of roster) byRank[n.rank] = (byRank[n.rank] ?? 0) + 1;
  return { total: roster.length, byRank, units: new Set(roster.map((n) => n.unitId)).size };
}
/** The people whose AI runs on this tick: one group at a time. */
export const thinkersAt = (tick: number, roster: readonly RosterNpc[] = ROSTER): RosterNpc[] => roster.filter((n) => n.aiGroup === tick % AI_GROUPS);
export const staffOf = (unitId: string, roster: readonly RosterNpc[] = ROSTER) => roster.filter((n) => n.unitId === unitId);

/** Everyone above this person, nearest boss first. */
export function chainOf(id: string, roster: readonly RosterNpc[] = ROSTER): RosterNpc[] {
  const by = new Map(roster.map((n) => [n.id, n]));
  const chain: RosterNpc[] = [];
  for (let n = by.get(id), guard = 0; n?.reportsTo && guard < 10; guard++) {
    n = by.get(n.reportsTo);
    if (n) chain.push(n);
  }
  return chain;
}
export const directReports = (id: string, roster: readonly RosterNpc[] = ROSTER) => roster.filter((n) => n.reportsTo === id);

/** Key hours (real local time) when a shop's owner works the counter. */
export const OWNER_HOURS = [[10, 12], [16, 18]] as const;
/** Who stands at the counter right now: the owner at key hours, the manager in the working day, otherwise the shift lead. */
export function counterPerson(unitId: string, hour: number, roster: readonly RosterNpc[] = ROSTER): RosterNpc | null {
  const crew = staffOf(unitId, roster);
  const owner = crew.find((n) => n.rank === "owner");
  const manager = crew.find((n) => n.rank === "manager");
  const lead = crew.find((n) => n.rank === "shift-lead");
  if (owner && OWNER_HOURS.some(([a, b]) => hour >= a && hour < b)) return owner;
  if (manager && hour >= 8 && hour < 18) return manager;
  return lead ?? manager ?? owner ?? null;
}

/** Hire a new person into a unit (a replacement, or growth). Same generators as the original roster, so they get a face, quirks and a story too. */
export function hire(unitId: string, rank: Rank, title: string, seq: number, reportsTo: string | null, unitName?: string): RosterNpc {
  const u: Unit = buildUnits().find((x) => x.id === unitId) ?? { id: unitId, name: unitName ?? unitId, kind: "office", where: "Shadow Tower", staff: [], owner: false };
  const id = `npc:${unitId}:hire-${seq}`;
  const name = hireName(id);
  return { id, name, rank, title, unitId, unitName: u.name, employer: PUBLIC_EMPLOYER, reportsTo, personality: personalityFor(id), backstory: backstoryFor(id, name, title, u), face: faceFor(id, u, rank), aiGroup: seq % AI_GROUPS, goal: GOAL[rank] };
}
