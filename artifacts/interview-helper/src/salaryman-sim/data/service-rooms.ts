/**
 * The rooms behind the back corridor, on every floor (user, Dec 22: "let us master one building's interior and systems"):
 * the power riser, the water riser and the storeroom. Real rooms with real doors, equipment to look after and keys. The
 * service key comes with a crew post; anyone else picks or forces the door. The risers run basement to roof, so they are
 * also where the shafts and tunnels will start.
 */
import type { FloorData, SimProp } from "../engine/types";
import { CORE_BLOCKS, type CoreBlock } from "./core";

export const SERVICE_KEY = "card:service";
export const SERVICE_KINDS = ["power_riser", "water_riser", "storage"] as const;
export const isServiceRoom = (b: CoreBlock) => (SERVICE_KINDS as readonly string[]).includes(b.kind);
/** Core rooms you walk into through a door tile (the elevators and stairs are used from their doors). */
export const hasDoorTile = (b: CoreBlock) => b.kind === "restroom" || isServiceRoom(b);
export const serviceRoom = (kind: (typeof SERVICE_KINDS)[number]) => CORE_BLOCKS.find((b) => b.kind === kind)!;
const NAME = { power_riser: "POWER ROOM", water_riser: "WATER ROOM", storage: "STOREROOM" } as const;

function fit(b: CoreBlock): SimProp[] {
  const id = `svc-${b.id}`;
  const p = (n: string, sprite: string, x: number, y: number, solid = true, extra: Partial<SimProp> = {}): SimProp => ({ id: `${id}-${n}`, kind: "furniture", sprite, x, y, solid, ...extra });
  const out: SimProp[] = [p("light", "lamp-lit", b.x1 - 1, b.y1 - 1, false)];
  if (b.kind === "storage") {
    for (let y = b.y0 + 1; y <= b.y0 + 5; y += 2) out.push(p(`shelf-w${y}`, "svc-shelf", b.x0 + 1, y), p(`shelf-e${y}`, "svc-shelf", b.x1 - 1, y));
    out.push(p("mop", "svc-mop", b.x0 + 1, b.y1 - 1));
  } else {
    // the riser itself fills the back wall; its panel stands in front, with room to work
    const kind = b.kind === "power_riser" ? "power" : "water";
    for (let x = b.x0 + 1; x < b.x1; x++) out.push(p(`trunk${x}`, `svc-${kind}`, x, b.y0 + 1));
    out.push(p("panel", `svc-panel-${kind}`, b.x0 + 1, b.y0 + 3, true, { interaction: "riser" }));
  }
  return out;
}
/** Give a floor its service rooms: doors where they are missing, a way out for anyone inside, and what is in them. */
export function withServiceRooms(data: FloorData): FloorData {
  const props = [...(data.props ?? [])];
  for (const b of CORE_BLOCKS) {
    if (!isServiceRoom(b)) continue;
    const i = props.findIndex((q) => q.id === `door-${b.id}`);
    const door: SimProp = {
      id: `door-${b.id}`, kind: "glass-door", sprite: "glass-door-left", x: b.doorX, y: b.doorY, solid: true, interaction: "door", open: false, auto: true,
      plate: NAME[b.kind as keyof typeof NAME],
      lock: { method: "keycard", key: "service", exitRect: { x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1 - 1 } },
    };
    if (i >= 0) props[i] = door; else props.push(door);
    props.push(...fit(b));
  }
  return { ...data, props };
}

// the rounds: each riser panel wants a look once a day
export const ROUNDS_KEY = "salaryman.sim.rounds";
export const ROUND_TIP = 25;
export const ROUND_DEBT = 40;
export const ROUND_XP = 10;
export const ROUND_HOURS = 0.5;
/** Check a riser panel today; false if you already did. */
export function checkRound(id: string, day: number): boolean {
  let o: { day: number; ids: string[] } = { day, ids: [] };
  try { const r = JSON.parse(localStorage.getItem(ROUNDS_KEY) ?? "null"); if (r?.day === day && Array.isArray(r.ids)) o = r; } catch { /* fresh */ }
  if (o.ids.includes(id)) return false;
  o.ids.push(id);
  try { localStorage.setItem(ROUNDS_KEY, JSON.stringify(o)); } catch { /* private mode */ }
  return true;
}
