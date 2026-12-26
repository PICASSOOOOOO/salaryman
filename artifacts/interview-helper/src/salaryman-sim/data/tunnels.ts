/**
 * The tunnels (user, Dec 22: "let us master one building's interior and systems and then we can explore tunnels, underground,
 * air vents and then the outside"). Phase 2 begins: a dark brick network under B6 that joins the basements without the service
 * elevator. Four ladders go up, each into the empty room beside a basement's back strip: the dock, the cells and both ends of
 * the pump floor. Those rooms are locked; a service card, a LOCKPICK or a CROWBAR opens them from the hall, and from inside
 * they always open. Down here: the hidden people (replicants off the books, docs/sim/3-story-and-world.md), two thieves, and
 * stashes somebody left. The way out to the city is bricked up until the outside opens (phase 3).
 */
import type { FloorData, SimProp } from "../engine/types";
import { BACK } from "./core";
import { SIZE } from "./plate-cuts";

export const TUNNEL_FLOOR = "B7";
const W = 128, H = 92, ROCK = "%";
type P = { x: number; y: number };

/** Where each ladder stands in the tunnels, and the basement room it climbs to. */
export const LADDERS = [
  { id: "nw", x: 12, y: 8, to: "B1", side: "w", sign: "THE DOCK" },
  { id: "ne", x: 115, y: 8, to: "B2", side: "e", sign: "THE CELLS" },
  { id: "sw", x: 12, y: 78, to: "B6", side: "w", sign: "PUMPS WEST" },
  { id: "se", x: 115, y: 78, to: "B6", side: "e", sign: "PUMPS EAST" },
] as const;
export type Ladder = (typeof LADDERS)[number];
const roomX = (side: "w" | "e") => (side === "w" ? Math.floor(BACK.x0 / 2) : Math.floor((BACK.x1 + SIZE - 1) / 2));
/** The hatch in the basement room, and the tile you climb out onto. */
export const hatchAt = (l: Ladder): P => ({ x: roomX(l.side), y: Math.floor(BACK.wall2 / 2) });
export const surfaceAt = (l: Ladder): P => ({ x: hatchAt(l).x, y: hatchAt(l).y + 2 });
export const footOf = (l: Ladder): P => ({ x: l.x, y: l.y + 2 });
/** The other end of a hatch or a ladder, from its prop id. */
export function climb(propId: string): { floor: string; at: P; down: boolean } | null {
  const l = LADDERS.find((a) => propId === `hatch-${a.id}` || propId === `ladder-${a.id}`);
  if (!l) return null;
  return propId.startsWith("hatch-") ? { floor: TUNNEL_FLOOR, at: footOf(l), down: true } : { floor: l.to, at: surfaceAt(l), down: false };
}
export const CLIMB_SECONDS = 3;

/** Open the empty room beside the back strip on a basement that has a ladder. */
export function withHatches(floorId: string, data: FloorData): FloorData {
  const mine = LADDERS.filter((l) => l.to === floorId);
  if (!mine.length) return data;
  const rows = [...data.rows], props = [...(data.props ?? [])];
  for (const l of mine) {
    const at = hatchAt(l), doorY = BACK.wall2;
    rows[doorY] = rows[doorY].slice(0, at.x) + "+" + rows[doorY].slice(at.x + 1);
    props.push(
      { id: `hatch-${l.id}`, kind: "hatch", sprite: "hatch", x: at.x, y: at.y, solid: true, interaction: "climb", plate: "TUNNELS" },
      { id: `door-hatch-${l.id}`, kind: "glass-door", sprite: "glass-door-left", x: at.x, y: doorY, solid: true, interaction: "door", open: false, auto: true, plate: "NO ENTRY",
        lock: { method: "keycard", key: "service", exitRect: l.side === "w" ? { x0: 0, y0: 0, x1: BACK.x0, y1: doorY - 1 } : { x0: BACK.x1, y0: 0, x1: SIZE - 1, y1: doorY - 1 } } },
      { id: `hatch-${l.id}-lamp`, kind: "furniture", sprite: "lamp-lit", x: at.x - 5, y: at.y, solid: true },
      { id: `hatch-${l.id}-crate`, kind: "furniture", sprite: "crate", x: at.x + 6, y: at.y - 2, solid: true },
      { id: `hatch-${l.id}-pallet`, kind: "furniture", sprite: "pallet", x: at.x + 8, y: at.y + 1, solid: true },
    );
  }
  return { ...data, rows, props };
}

/** The runs, as bent lines, five tiles wide. */
const RUNS: P[][] = ([
  [[12, 10], [44, 10], [44, 20], [84, 20], [84, 10], [115, 10]],
  [[12, 80], [36, 80], [36, 70], [92, 70], [92, 80], [115, 80]],
  [[12, 10], [12, 40], [22, 40], [22, 60], [12, 60], [12, 80]],
  [[115, 10], [115, 36], [104, 36], [104, 58], [115, 58], [115, 80]],
  [[64, 20], [64, 84]], [[22, 48], [104, 48]],
] as Array<Array<[number, number]>>).map((r) => r.map(([x, y]) => ({ x, y })));
/** Dead ends off the runs, each with a stash: the middle of the room, and the tile on the run it opens from. */
const NOOKS: Array<{ at: P; from: P }> = [
  { at: { x: 28, y: 20 }, from: { x: 28, y: 10 } }, { at: { x: 100, y: 21 }, from: { x: 100, y: 10 } },
  { at: { x: 76, y: 32 }, from: { x: 64, y: 32 } }, { at: { x: 34, y: 36 }, from: { x: 34, y: 48 } },
  { at: { x: 92, y: 60 }, from: { x: 92, y: 48 } }, { at: { x: 24, y: 70 }, from: { x: 12, y: 70 } },
  { at: { x: 50, y: 60 }, from: { x: 50, y: 70 } }, { at: { x: 104, y: 70 }, from: { x: 115, y: 70 } },
];
export const CAMP = { x0: 50, y0: 40, x1: 78, y1: 55, x: 64, y: 48 } as const;

function rows(): string[] {
  const g = Array.from({ length: H }, () => Array.from({ length: W }, () => ROCK));
  const carve = (x0: number, y0: number, x1: number, y1: number) => { for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) g[y][x] = "."; };
  const run = (a: P, b: P, r: number) => carve(Math.min(a.x, b.x) - r, Math.min(a.y, b.y) - r, Math.max(a.x, b.x) + r, Math.max(a.y, b.y) + r);
  for (const line of RUNS) for (let i = 1; i < line.length; i++) run(line[i - 1], line[i], 2);
  for (const l of LADDERS) carve(l.x - 6, l.y - 2, l.x + 6, l.y + 5);
  for (const n of NOOKS) { run(n.from, n.at, 1); carve(n.at.x - 4, n.at.y - 3, n.at.x + 4, n.at.y + 3); }
  carve(CAMP.x0, CAMP.y0, CAMP.x1, CAMP.y1);
  // a wall wherever the brick meets open floor; the rest is solid rock
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    if (g[y][x] !== ROCK) continue;
    for (let d = 0; d < 9; d++) if (g[y + Math.floor(d / 3) - 1]?.[x + (d % 3) - 1] === ".") { g[y][x] = "#"; break; }
  }
  return g.map((r) => r.join(""));
}

/** Where the hidden people sit, round two fires. */
export const HIDDEN: Array<P & { id: string; name: string; line: string; gossip: string }> = [
  { id: "tunnel-0", name: "Asa", x: 57, y: 44, line: "You came down the ladder like you knew it was there. Sit if you're cold.", gossip: "The company counts us every night. The number is always wrong. We like it that way." },
  { id: "tunnel-1", name: "Nine", x: 61, y: 43, line: "I was a clerk on five. Then they wrote me off, so I wrote myself off first.", gossip: "The south wall is new brick. Somebody up there is afraid of the street." },
  { id: "tunnel-2", name: "Wren", x: 71, y: 44, line: "Keep your light low. The walls carry it.", gossip: "The dock ladder comes up inside the gate. No permit, no booth, no questions." },
  { id: "tunnel-3", name: "Tolliver", x: 57, y: 52, line: "Water's from the pumps. They think it's a leak.", gossip: "One ladder comes up by the cells. We don't use it much. Not many come back down." },
  { id: "tunnel-4", name: "Ko", x: 71, y: 52, line: "Nobody owns anything down here. Take what's in the crates, but leave the blankets.", gossip: "New things turn up in the crates every day. We don't ask who from." },
  { id: "tunnel-5", name: "Marrow", x: 74, y: 47, line: "They made us strong and told us we were broken. One of those was a mistake.", gossip: "It isn't time yet. You'll hear when it is." },
];
export const PROWLERS = [
  { id: "tunnel-thief-0", name: "Latch", route: [{ x: 30, y: 48 }, { x: 22, y: 58 }, { x: 40, y: 70 }, { x: 64, y: 70 }] },
  { id: "tunnel-thief-1", name: "Soot", route: [{ x: 96, y: 48 }, { x: 104, y: 40 }, { x: 84, y: 16 }, { x: 64, y: 28 }] },
] as const;

function props(): SimProp[] {
  const p = (id: string, sprite: string, x: number, y: number, solid = true, extra: Partial<SimProp> = {}): SimProp => ({ id: `tun-${id}`, kind: "furniture", sprite, x, y, solid, ...extra });
  const out: SimProp[] = [];
  for (const l of LADDERS) {
    out.push({ id: `ladder-${l.id}`, kind: "hatch", sprite: "ladder", x: l.x, y: l.y - 1, solid: true, interaction: "climb", plate: `UP TO ${l.to}` });
    out.push(p(`sign-${l.id}`, `namesign-n-service-${l.sign}`, l.x, l.y - 3, false, { kind: "sign" }), p(`lamp-${l.id}`, "lamp-lit", l.x - 5, l.y));
  }
  // a work lamp every so often, against the wall: long dark stretches between them
  ([[30, 8], [58, 18], [70, 22], [98, 8], [10, 28], [24, 46], [40, 46], [88, 50], [102, 46], [113, 26], [10, 68], [44, 72], [80, 72], [62, 62], [117, 66]] as const).forEach(([x, y], i) => out.push(p(`light${i}`, "lamp-lit", x, y)));
  NOOKS.forEach((n, i) => {
    out.push({ id: `stash-${i}`, kind: "stash", sprite: "crate", x: n.at.x, y: n.at.y - 2, solid: true, interaction: "stash" });
    out.push(p(`junk${i}`, i % 2 ? "pallet" : "barrel-fire", n.at.x + 3, n.at.y + 2), p(`junkb${i}`, "crate", n.at.x - 3, n.at.y - 2));
  });
  for (const [k, x] of [[0, 59], [1, 69]] as const) {
    out.push(p(`fire${k}`, "barrel-fire", x, 45), p(`fireb${k}`, "barrel-fire", x, 51));
    for (const [j, dx, dy] of [[0, -7, 1], [1, -5, 7], [2, 6, 0]] as const) out.push(p(`bed${k}${j}`, "bedroll", x + dx, 44 + dy, false));
  }
  out.push(p("tent0", "tent", 53, 42), p("tent1", "tent", 75, 42), p("tent2", "tent", 53, 53), p("tent3", "tent", 75, 53));
  // the way out, for now a wall of new brick
  out.push(p("wayout", "namesign-n-service-HUDA CITY · BRICKED UP", 64, 87, false, { kind: "sign" }), p("wayout-a", "pallet", 63, 86), p("wayout-b", "crate", 65, 86));
  return out;
}

export function buildTunnelFloor(): { data: FloorData } {
  return { data: {
    id: `floor-${TUNNEL_FLOOR}`, label: "THE TUNNELS", source: "data/tunnels.ts: under the basements.", spawn: footOf(LADDERS[2]), rows: rows(),
    rooms: [{ id: "tunnel-camp", label: "THE CAMP", rect: [CAMP.x0, CAMP.y0, CAMP.x1 - CAMP.x0 + 1, CAMP.y1 - CAMP.y0 + 1] }],
    props: props(), restSeats: [],
  } };
}

// ---- the stashes: each can be searched once a day; what is inside is set by the day, so reopening never rerolls it ----
export const STASH_KEY = "salaryman.sim.stashes";
const FINDS = ["BANDAGE", "ELECTROLYTES", "STAMINA TABS", "LOCKPICK", "FLASHLIGHT", "POWER BANK", "CROWBAR"] as const;
function hash(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return (h >>> 0) / 4294967296; }
/** A quarter are empty; the rest hold a little cash or something useful. */
export function stashFind(id: string, day: number): { cash: number; item?: string } {
  const r = hash(`${id}:${day}`), s = hash(`what:${id}:${day}`);
  return r < 0.25 ? { cash: 0 } : r < 0.65 ? { cash: 10 + Math.round(s * 7) * 10 } : { cash: 0, item: FINDS[Math.floor(s * FINDS.length)] };
}
/** Search it: null if you already have today. */
export function searchStash(id: string, day: number): { cash: number; item?: string } | null {
  let o: { day: number; ids: string[] } = { day, ids: [] };
  try { const r = JSON.parse(localStorage.getItem(STASH_KEY) ?? "null"); if (r?.day === day && Array.isArray(r.ids)) o = r; } catch { /* fresh */ }
  if (o.ids.includes(id)) return null;
  o.ids.push(id);
  try { localStorage.setItem(STASH_KEY, JSON.stringify(o)); } catch { /* private mode */ }
  return stashFind(id, day);
}
