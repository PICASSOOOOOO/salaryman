/**
 * Ready-made suite floor plans (user, Dec 18: "start with pre made suite floor plans to make it easier on us rather than
 * a customization system. The construction people can come and build it. It can take a few hours depending on the
 * space."). A plan is laid out from the suite's own door: `u` runs along the door wall, `v` is the depth in from the
 * door, so every plan fits every suite. A clear aisle runs in from the door. Building runs on the real clock: the crew
 * finishes the pieces one by one over a few hours, by the suite's floor area.
 *
 * Suite templates (user: "settings can be copied and sent to other suites"): a template keeps a suite's plan, business
 * and logo so it can be put on another suite you hold. Both are private and live only in the suite's settings.
 */
import { withRadio } from "./office-radio";
import { propHalfWidth } from "../engine/world";
import { catalogItem, type PieceType, type Rect } from "./build";
import { PLATE, unitGeom } from "./tower-floors";

export type PlanId = "bare" | "open-office" | "reception" | "lounge" | "team" | "executive" | "conference" | "showroom" | "hq";
/** offices come private (fogged to anyone outside); the owner can clear any of them in SUITE SETTINGS > PRIVACY */
const PRIVATE_PLATES = new Set(["CEO · OWNER", "OFFICE"]);
export type PlannedPiece = { type: PieceType; x: number; y: number; face?: "n" | "s" | "e" | "w"; plate?: string; priv?: boolean };
export type SuitePlan = { id: PlanId; name: string; blurb: string };

export const PLANS: readonly SuitePlan[] = [
  { id: "hq", name: "HEADQUARTERS", blurb: "Bullpens of desks first, then a conference room, a break room, a game room with a pool table and arcade, a bar, and your office" },
  { id: "team", name: "TEAM OFFICE", blurb: "A desk and chair for everyone on your team, a front desk, a meeting table and a cooler" },
  { id: "executive", name: "EXECUTIVE SUITE", blurb: "Front desk and waiting room, a glass wall, a big corner office with a sofa set and a meeting table" },
  { id: "conference", name: "CONFERENCE ROOM", blurb: "One long table with chairs down both sides, a lamp at each end, a radio" },
  { id: "showroom", name: "SHOWROOM", blurb: "An open floor to show your work: sofas and plants along the walls, lamps, a counter by the door" },
  { id: "reception", name: "RECEPTION & PRIVATE OFFICE", blurb: "A front desk and waiting sofa, a glass wall, your own office behind it" },
  { id: "open-office", name: "OPEN OFFICE", blurb: "Rows of desks and chairs, a water cooler and plants" },
  { id: "lounge", name: "LOUNGE STUDIO", blurb: "Sofas, low tables, lamps and a radio" },
  { id: "bare", name: "BARE", blurb: "Clear it out: everything goes back to the B1 warehouse" },
];
export const planById = (id: string) => PLANS.find((p) => p.id === id);

type Frame = { rect: Rect; face: "e" | "w" | "n" | "s"; U: number; D: number; aisle: number; at: (u: number, v: number) => { x: number; y: number } };

/** The suite's interior seen from its door. */
export function suiteFrame(slotId: string): Frame | null {
  const m = /^(\d{2})-(\d{2})$/.exec(slotId);
  if (!m) return null;
  const g = unitGeom(Number(m[2]) - 1, m[1] === "01" ? PLATE.lobbyEdges : PLATE.upperEdges);
  const rect = { x0: g.x0, x1: g.x1, y0: g.y0, y1: g.y1 };
  const along = g.face === "e" || g.face === "w";
  const U = along ? g.y1 - g.y0 + 1 : g.x1 - g.x0 + 1;
  const D = along ? g.x1 - g.x0 + 1 : g.y1 - g.y0 + 1;
  const aisle = Math.max(0, Math.min(U - 1, along ? g.doorY - g.y0 : g.doorX - g.x0));
  const at = (u: number, v: number) => {
    if (g.face === "e") return { x: g.x1 - v, y: g.y0 + u };
    if (g.face === "w") return { x: g.x0 + v, y: g.y0 + u };
    if (g.face === "n") return { x: g.x0 + u, y: g.y0 + v };
    return { x: g.x0 + u, y: g.y1 - v };
  };
  return { rect, face: g.face, U, D, aisle, at };
}

/** The pieces a plan puts in this suite, in the order the crew builds them (walls first). */
/** parking (user, Dec 19: "some floor plan layouts for offices should have a parking area, especially if they own an ape;
 *  it depends on their business"): one front corner room becomes a garage for your rides, its wide door off the waiting
 *  room by the suite door, locked to your vehicles and guests with the code. */
export type PlanOptions = { staff?: number; parking?: boolean };
export const PARKING_PLATE = "PARKING";
/** What gives way first when a room has no way in: a plant before a lamp, anything before a desk. Walls and doors never do. */
const GIVES_WAY: Partial<Record<string, number>> = { plant: 1, lamp: 1.5, rug: 0, rugsm: 0, cooler: 3, table: 3, chair: 3, sofa: 4, radio: 3, tv: 3, stool: 2, closet: 5, locker: 5 };
/**
 * Every layout can be walked (Dec 23: desks and sofas block three tiles, and in many suites they sealed off whole rooms).
 * From the suite's door, each piece must be reachable; where one isn't, the cheapest piece in the way is left out.
 */
export function clearTheWay(slotId: string, pieces: PlannedPiece[]): PlannedPiece[] {
  const f = suiteFrame(slotId);
  if (!f || !pieces.length) return pieces;
  let list = [...pieces];
  const key = (x: number, y: number) => x * 4096 + y;
  const inside = new Set<number>();
  for (let u = 0; u < f.U; u++) for (let v = 0; v < f.D; v++) { const p = f.at(u, v); inside.add(key(p.x, p.y)); }
  const start = f.at(f.aisle, 0), STEPS = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
  const cellsOf = (p: PlannedPiece): number[] => {
    const c = catalogItem(p.type);
    if (!c?.solid || /^door/.test(p.type)) return [];
    const hw = propHalfWidth(c.sprite), out: number[] = [];
    for (let d = -hw; d <= hw; d++) { const k = key(p.x + d, p.y); if (inside.has(k)) out.push(k); }
    return out;
  };
  for (let round = 0; round < 60; round++) {
    const owners = new Map<number, number[]>();
    list.forEach((p, i) => { for (const k of cellsOf(p)) owners.set(k, [...(owners.get(k) ?? []), i]); });
    const costAt = (k: number) => (owners.get(k) ?? []).reduce((a, i) => a + (/^wall/.test(list[i].type) ? Infinity : GIVES_WAY[list[i].type] ?? 12), 0);
    // cheapest way from the door to every tile, counting what would have to go
    const dist = new Map<number, number>([[key(start.x, start.y), costAt(key(start.x, start.y))]]), from = new Map<number, number>();
    const open = new Set(dist.keys());
    while (open.size) {
      let cur = -1, best = Infinity;
      for (const k of open) { const d = dist.get(k)!; if (d < best) { best = d; cur = k; } }
      if (cur < 0) break;
      open.delete(cur);
      const x = Math.floor(cur / 4096), y = cur % 4096;
      for (const [dx, dy] of STEPS) { const k = key(x + dx, y + dy); if (!inside.has(k)) continue; const d = best + costAt(k) + 0.001; if (d < (dist.get(k) ?? Infinity)) { dist.set(k, d); from.set(k, cur); open.add(k); } }
    }
    const isFree = (k: number) => (dist.get(k) ?? Infinity) < 1;
    let fix: number[] | null = null;
    for (let i = 0; i < list.length && !fix; i++) {
      const p = list[i];
      if (/^(wall|door)/.test(p.type)) continue;
      const mine = cellsOf(p); if (!mine.length) continue;
      // small things may stand a tile back (you reach a chair over the corner of its desk); the rest you walk right up to
      const small = /^(chair|stool|plant|lamp)/.test(p.type);
      const near = mine.flatMap((k) => { const x = Math.floor(k / 4096), y = k % 4096; const o: number[] = []; for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) if (Math.abs(a) + Math.abs(b) === 1 || (small && Math.abs(b) <= 1)) o.push(key(x + a, y + b)); return o; });
      if (near.some(isFree)) continue;
      const to = near.filter((k) => dist.has(k) && Number.isFinite(dist.get(k)!)).sort((a, b) => dist.get(a)! - dist.get(b)!)[0];
      if (to === undefined) { fix = [i]; break; } // walled in for good: it was never going to be used
      const gone = new Set<number>();
      for (let k: number | undefined = to; k !== undefined; k = from.get(k)) for (const o of owners.get(k) ?? []) gone.add(o);
      fix = gone.size ? [...gone] : [i];
    }
    if (!fix) return list;
    const drop = new Set(fix); list = list.filter((_, i) => !drop.has(i));
  }
  return list;
}
const planCache = new Map<string, PlannedPiece[]>();
export function planPieces(slotId: string, planId: PlanId, opts: PlanOptions = {}): PlannedPiece[] {
  const k = `${slotId}|${planId}|${opts.staff ?? ""}|${opts.parking ? 1 : 0}`;
  let v = planCache.get(k);
  if (!v) { v = withRadio(slotId, clearTheWay(slotId, drawPlan(slotId, planId, opts))); if (planCache.size > 200) planCache.clear(); planCache.set(k, v); }
  return v.map((p) => ({ ...p }));
}
function drawPlan(slotId: string, planId: PlanId, opts: PlanOptions): PlannedPiece[] {
  const f = suiteFrame(slotId);
  if (!f || planId === "bare") return [];
  const { U, D, aisle } = f;
  const rooms = ROOMED[planId] ?? null;
  // a suite too small for headquarters gets the team office instead
  if (planId === "hq" && !(U >= 15 && D >= 14)) return drawPlan(slotId, "team", opts);
  const out: PlannedPiece[] = [];
  const seen = new Set<string>();
  // walls and doors run along u (across the suite) or along v (front to back); in the world that is x or y by the door's side
  const horizontalU = f.face === "n" || f.face === "s";
  const put = (type: PieceType, u: number, v: number, along: "u" | "v" = "u", plate?: string) => {
    if (u < 0 || u >= U || v < 0 || v >= D) return;
    if (type === "wall" || type === "door") { const h = (along === "u") === horizontalU; if (!h) type = type === "wall" ? "wallv" : "doorv"; }
    else if (Math.abs(u - aisle) <= 1 && !rooms) return; // the aisle from the door stays clear in open plans
    const p = f.at(u, v);
    const k = `${p.x},${p.y}`;
    if (seen.has(k)) {
      // a door cuts into a wall already drawn there
      if (type === "door" || type === "doorv") { const i = out.findIndex((o) => o.x === p.x && o.y === p.y && (o.type === "wall" || o.type === "wallv")); if (i >= 0) out[i] = plate ? { type, ...p, plate, ...(PRIVATE_PLATES.has(plate) ? { priv: true } : {}) } : { type, ...p }; }
      return;
    }
    seen.add(k);
    // machines on the door wall face into the room (user, Dec 18: "machines are blocked off and hidden")
    const inward = ({ e: "w", w: "e", n: "s", s: "n" } as const)[f.face];
    out.push(type === "atm" || type === "vending" || type === "payphone" ? { type, ...p, face: inward } : plate ? { type, ...p, plate, ...(PRIVATE_PLATES.has(plate) ? { priv: true } : {}) } : { type, ...p });
  };
  const side = aisle > U / 2 ? -1 : 1; // which way from the aisle has more room
  const far = side > 0 ? U - 1 : 0;
  if (rooms && U >= 15 && D >= 14) {
    buildRooms(rooms, opts.staff ?? 4, { U, D, aisle, put, at: f.at }, !!opts.parking);
  } else   if (planId === "open-office") {
    for (let v = 3; v < D - 2; v += 3) for (let u = 1; u < U - 1; u += 3) { put("desk", u, v); put("chair", u, v + 1); }
    put("plant", 0, D - 1); put("plant", U - 1, D - 1); put("cooler", aisle + 2 * side, D - 1); put("lamp", far, 0);
  } else if (planId === "reception") {
    const wallV = Math.max(4, D - Math.max(4, Math.floor(D * 0.4)));
    if (D >= 7) for (let u = 0; u < U; u++) put(u === aisle ? "door" : "wall", u, wallV, "u", u === aisle ? ROOM_PLATE.exec : undefined);
    // the front: a reception desk beside the aisle, the waiting sofa against the far side
    put("desk", aisle + 2 * side, 2); put("chair", aisle + 2 * side, 3);
    put("sofa", far, 2); put("table", far - side, 2); put("plant", far, 0); put("plant", aisle - 2 * side, 0);
    // behind the glass: your own office
    const back = D >= 7 ? wallV + 2 : D - 2;
    put("desk", aisle + 2 * side, back); put("chair", aisle + 2 * side, back + 1);
    put("lamp", far, D - 1); put("sofa", far, back); put("cooler", aisle - 2 * side, D - 1); put("plant", 0, D - 1); put("plant", U - 1, D - 1);
  } else if (planId === "team") {
    // one desk per person (from the org's records, or the number given), front desk by the door, table at the back
    let left = Math.max(1, Math.min(60, opts.staff ?? 4));
    put("desk", aisle + 2 * side, 2); put("chair", aisle + 2 * side, 3);
    for (let v = 5; v < D - 4 && left > 0; v += 3) for (let u = 1; u < U - 1 && left > 0; u += 3) {
      const before = out.length; put("desk", u, v); if (out.length > before) { put("chair", u, v + 1); left--; }
    }
    const tv = D - 3; for (let du = -2; du <= 2; du++) put("table", far - side * (3 + du), tv);
    for (let du = -2; du <= 2; du++) { put("chair", far - side * (3 + du), tv - 1); put("chair", far - side * (3 + du), tv + 1); }
    put("cooler", 0, D - 1); put("plant", U - 1, 0); put("plant", 0, 0);
  } else if (planId === "executive") {
    const wallV = Math.max(4, Math.floor(D * 0.45));
    if (D >= 8) for (let u = 0; u < U; u++) put(u === aisle ? "door" : "wall", u, wallV, "u", u === aisle ? ROOM_PLATE.exec : undefined);
    put("desk", aisle + 2 * side, 2); put("chair", aisle + 2 * side, 3);
    put("sofa", far, 1); put("sofa", far, 3); put("table", far - side, 2); put("plant", far, 0);
    const b = D >= 8 ? wallV + 2 : D - 3;
    put("desk", far - side * 2, D - 2); put("chair", far - side * 2, D - 3); put("lamp", far, D - 1);
    put("sofa", aisle - 3 * side, b); put("sofa", aisle - 3 * side, b + 2); put("table", aisle - 4 * side, b + 1);
    for (let du = 0; du < 3; du++) { put("table", aisle + (3 + du) * side, b + 1); put("chair", aisle + (3 + du) * side, b); put("chair", aisle + (3 + du) * side, b + 2); }
    put("cooler", 0, D - 1); put("plant", U - 1, D - 1); put("plant", 0, wallV - 1);
  } else if (planId === "conference") {
    const mid = Math.floor(D / 2);
    // one table of up to 12 places a side, on the roomier side of the aisle
    const start = side > 0 ? aisle + 3 : Math.max(2, aisle - 15);
    // a shorter table with a chair at each head (user, Dec 18: "chairs at the head of the table, shorten the table")
    let first = -1, last = -1;
    for (let u = start, n = 0; u < U - 2 && n < 5; u++) { if (Math.abs(u - aisle) <= 1) { if (n > 0) break; continue; } if (first < 0) first = u; last = u; put("chair", u, mid - 1); put("table", u, mid); put("chair", u, mid + 1); n++; }
    if (first >= 0) { put("chair", first - 1, mid); put("chair", last + 1, mid); }
    put("lamp", 0, mid); put("lamp", U - 1, mid); put("radio", far, D - 1); put("plant", 0, D - 1); put("plant", U - 1, D - 1); put("cooler", far, 0);
  } else if (planId === "showroom") {
    put("desk", aisle + 2 * side, 1); put("chair", aisle + 2 * side, 2);
    for (let v = 2; v < D - 1; v += 4) { put("sofa", 0, v); put("sofa", U - 1, v); put("plant", 0, v + 2); put("plant", U - 1, v + 2); }
    for (let u = 3; u < U - 3; u += 6) { put("lamp", u, D - 1); put("plant", u + 2, D - 1); }
  } else if (planId === "lounge") {
    for (let v = 3; v < D - 1; v += 4) { put("sofa", aisle + 2 * side, v); put("table", aisle + 3 * side, v); put("sofa", aisle + 4 * side, v); }
    put("radio", far, D - 1); put("lamp", 0, 0); put("lamp", U - 1, 0); put("lamp", far, D - 1 - 1); put("plant", 0, D - 1); put("plant", U - 1, D - 1);
  }
  // parking in a suite too small for rooms (user, Dec 19, Picasso's lobby office): the roomier front corner beside the
  // aisle is walled off as a garage, its three-panel door on the aisle side, and whatever stood there moves out
  let machineSide = 1;
  if (opts.parking && !out.some((o) => o.plate === PARKING_PLATE) && D >= 9 && planId !== "showroom") {
    const westRoom = aisle - 2, eastRoom = U - 1 - (aisle + 2);
    const gWest = westRoom >= eastRoom;
    machineSide = gWest ? 1 : -1;
    const g0 = gWest ? 0 : aisle + 2, g1 = gWest ? aisle - 2 : U - 1, gv = 4;
    if (g1 - g0 >= 3) {
      const inside = (o: PlannedPiece) => { for (let u = g0; u <= g1; u++) for (let v = 0; v <= gv + 1; v++) { const q = f.at(u, v); if (q.x === o.x && q.y === o.y) return true; } return false; };
      for (let i = out.length - 1; i >= 0; i--) if (inside(out[i])) { seen.delete(`${out[i].x},${out[i].y}`); out.splice(i, 1); }
      for (let u = g0; u <= g1; u++) put("wall", u, gv + 1, "u");
      const edge = gWest ? g1 + 1 : g0 - 1;
      for (let v = 0; v <= gv + 1; v++) put(v >= 1 && v <= 3 ? "door" : "wall", edge, v, "v", v >= 1 && v <= 3 ? PARKING_PLATE : undefined);
    }
  }
  // every layout comes with a cash machine and a VEND KING by the door (free, like the chairs)
  if (!out.some((o) => o.type === "atm")) { put("atm", aisle + 3 * machineSide, 0); put("vending", aisle + 4 * machineSide, 0); put("payphone", aisle + 5 * machineSide, 0); }
  const order = (t: PieceType) => (t === "wall" || t === "door" || t === "wallv" || t === "doorv" ? 0 : 1);
  return out.sort((a, b) => order(a.type) - order(b.type));
}

type RoomKind = "exec" | "office" | "conference" | "lounge" | "bullpen" | "break" | "game" | "bar";
/**
 * Plans built as real offices (user, Dec 18: "offices should be quartered off: a lobby and a hallway that leads to other
 * parts that open into lounges, conference rooms and private offices, with desks put outside as well; lobbies small like
 * a doctor's office; there's not a lot of space"): a small waiting room at the door with the front desk, a hallway
 * straight back, rooms off both sides of it with their doors on the hall, and open desks in the front corners outside them.
 */
const ROOMED: Partial<Record<PlanId, RoomKind[]>> = {
  // work first (user, Dec 18: "layouts should prioritize space for desks/terminals and chairs, seating, conference rooms,
  // break rooms, game rooms, bars"): bullpens of desks lead, then the rooms people meet and rest in
  // offices sized by title (user, Dec 18: "how do I know which one is the executive office; offices should be sized and
  // proportioned based on title"): "exec" is the owner's corner office, twice the width of any other room, with its own
  // big desk, sofa set on a rug, a safe and a cooler; other private offices are a manager's, one room wide
  reception: ["exec", "bullpen", "break", "conference"],
  executive: ["exec", "conference", "bullpen", "bar", "office"],
  team: ["bullpen", "conference", "bullpen", "break", "game"],
  // your office comes second so the smaller suites, which only fit the first few rooms, always have it
  hq: ["bullpen", "exec", "conference", "break", "bullpen", "game", "bar"],
};
type Put = (type: PieceType, u: number, v: number, along?: "u" | "v", plate?: string) => void;
/** door plates (user, Dec 18: "how do I know which one is the executive office") */
const ROOM_PLATE: Record<RoomKind, string> = { exec: "CEO · OWNER", office: "OFFICE", conference: "CONFERENCE", lounge: "LOUNGE", bullpen: "BULLPEN", break: "BREAK ROOM", game: "GAME ROOM", bar: "BAR" };
function buildRooms(kinds: RoomKind[], staff: number, g: { U: number; D: number; aisle: number; put: Put; at: (u: number, v: number) => { x: number; y: number } }, parking = false) {
  const { U, D, aisle, put } = g;
  const L = 3;                                                        // lobby depth: small, a doctor's waiting room (user, Dec 18: "the lobby should be small")
  const lw = 4;                                                       // lobby half width (room for the machines and the front desk)
  // every layout comes with a cash machine and a VEND KING by the door (user, Dec 18: "so we don't have to run to the bank")
  // ... and a payphone (user, Dec 18: "should come with VEND KING, ATM and payphone"), all on the front wall with a free tile
  // in front of each, so nothing blocks or hides them
  const wide = U >= D;
  if (!wide) { put("atm", aisle - lw + 1, 0); put("vending", aisle - lw + 2, 0); put("payphone", aisle + lw - 1, 0); }
  // lobby: solid side walls; the front rooms open onto the hall behind (user, Dec 18: "front room doors should be
  // accessible through the hallway"); deep suites have no hall there, so theirs stay on the lobby
  // the garage takes the roomier front corner: its wide door (three panels) opens off the waiting room, by the suite door
  const garageWest = parking && aisle - lw >= U - 1 - (aisle + lw);
  const garageSide = parking ? (garageWest ? aisle - lw : aisle + lw) : -1;
  for (let v = 0; v <= L; v++) for (const u of [aisle - lw, aisle + lw]) {
    if (u === garageSide) { put(v >= 1 && v <= 3 ? "door" : "wall", u, v, "v", v >= 1 && v <= 3 ? PARKING_PLATE : undefined); continue; }
    put(!wide && v === Math.floor(L / 2) + 1 ? "door" : "wall", u, v, "v");
  }
  for (let u = 0; u < U; u++) {
    if (u >= aisle - 1 && u <= aisle + 1) continue;
    const inGarage = parking && (garageWest ? u < aisle - lw : u > aisle + lw);
    const cornerDoor = !inGarage && wide && (u === Math.floor((aisle - lw - 1) / 2) || u === Math.floor((aisle + lw + 1 + U - 1) / 2));
    put(cornerDoor ? "door" : "wall", u, L + 1, "u", cornerDoor ? "OPEN DESKS" : undefined);
  }
  // waiting room: the front desk, couches against the side walls (user, Dec 18: "let the lobby have couches against the
  // wall"), a low table and a plant
  put("desk", aisle + 2, 2); put("chair", aisle + 2, 3);
  put("sofa", aisle - lw + 1, 1); put("sofa", aisle - lw + 1, 2); put("table", aisle - lw + 2, 1);
  put("sofa", aisle + lw - 1, 1);
  put("plant", aisle + lw - 1, L);
  // front corners: open desks outside the offices (assistants, the team)
  let left = Math.max(1, staff);
  for (const [u0, u1] of [[0, aisle - lw - 1], [aisle + lw + 1, U - 1]] as const) {
    if (parking && (garageWest ? u1 < aisle : u0 > aisle)) { put("plant", garageWest ? u0 : u1, 0); continue; } // the garage stays clear for parking
    for (let v = 1; v <= L - 1 && left > 0; v += 2) for (let u = u0 + 1; u <= u1 - 1 && left > 0; u += 3) { put("desk", u, v); put("chair", u, v + 1); left--; }
    put("plant", u0, 0); put("plant", u1, 0);
  }
  let k = 0;
  const take = () => left--, staffLeft = () => left;
  if (U >= D) {
    // wide suites: a hall runs across behind the lobby, rooms side by side along the back, each door on the hall
    const hall0 = L + 2, front = L + 5, B = D - front - 1;
    for (let u = 0; u < U; u++) put("wall", u, front, "u");
    const n = Math.max(2, Math.min(5, Math.floor(U / 9)));
    const list = Array.from({ length: n }, (_, r) => kinds[(k + r) % kinds.length]); k += n;
    const weight = (kk: RoomKind) => (kk === "exec" ? 2 : 1);
    const total = list.reduce((t, kk) => t + weight(kk), 0);
    let a0 = 0;
    for (let r = 0; r < n; r++) {
      const w = Math.floor((U * weight(list[r])) / total);
      const a1 = r === n - 1 ? U - 1 : a0 + w - 2;
      if (r < n - 1) for (let v = front + 1; v < D; v++) put("wall", a1 + 1, v, "v");
      put("door", Math.floor((a0 + a1) / 2), front, "u", ROOM_PLATE[list[r]]);
      const s0 = a0;
      furnishRoom(list[r], (a, b) => [s0 + a, front + 1 + b], a1 - a0 + 1, B, put, staffLeft, take);
      a0 = a1 + 2;
    }
    // the long wall across the hall from the offices (user, Dec 18: "machines along the hallway ... across the office
    // entrance, there's a long wall that's empty"): cash machine, VEND KING, payphone and a cooler, each facing the doors
    const doorsAt = new Set<number>([Math.floor((aisle - lw - 1) / 2), Math.floor((aisle + lw + 1 + U - 1) / 2)]);
    const spots = [aisle + 3, aisle + 5, aisle - 3, aisle - 5, aisle + 7, aisle - 7].filter((u) => u > 0 && u < U - 1 && !doorsAt.has(u));
    (["atm", "vending", "payphone", "cooler"] as const).forEach((t, i) => { if (spots[i] !== undefined) put(t, spots[i], hall0); });
  } else {
    // deep suites: a hall straight back from the lobby, rooms off both sides with their doors on the hall
    const hallL = aisle - 2, hallR = aisle + 2, top = L + 2, depth = D - top;
    for (let v = top; v < D; v++) { put("wall", hallL, v, "v"); put("wall", hallR, v, "v"); }
    const perSide = Math.max(1, Math.min(3, Math.floor(depth / 6)));
    for (const side of [-1, 1]) {
      const u0 = side < 0 ? 0 : hallR + 1, u1 = side < 0 ? hallL - 1 : U - 1;
      if (u1 - u0 < 3) continue;
      const list = Array.from({ length: perSide }, (_, r) => kinds[(k + r) % kinds.length]); k += perSide;
      const weight = (kk: RoomKind) => (kk === "exec" ? 2 : 1);
      const total = list.reduce((t, kk) => t + weight(kk), 0);
      let v0 = top;
      for (let r = 0; r < perSide; r++) {
        const h = Math.floor((depth * weight(list[r])) / total);
        const v1 = r === perSide - 1 ? D - 1 : v0 + h - 2;
        if (r < perSide - 1) for (let u = u0; u <= u1; u++) put("wall", u, v1 + 1, "u");
        put("door", side < 0 ? hallL : hallR, Math.floor((v0 + v1) / 2), "v", ROOM_PLATE[list[r]]);
        // in a side room, "a" runs front to back and "b" away from the hall
        const s0 = v0;
        furnishRoom(list[r], (a, b) => [side < 0 ? u1 - b : u0 + b, s0 + a], v1 - v0 + 1, u1 - u0 + 1, put, staffLeft, take);
        v0 = v1 + 2;
      }
    }
  }
}
/** Furnish one room. `at(a, b)`: a runs along the wall with the door, b goes back from it (0 by the door wall). */
function furnishRoom(kind: RoomKind, at: (a: number, b: number) => [number, number], A: number, B: number, put: Put, staffLeft: () => number, take: () => void) {
  const P = (t: PieceType, a: number, b: number) => { if (a < 0 || b < 0 || a >= A || b >= B) return; const [u, v] = at(a, b); put(t, u, v); };
  const mid = Math.floor(A / 2), back = B - 1;
  if (kind === "exec") {
    // the owner and CEO's office (user, Dec 18: "adjusted for the owner CEO"; "doesn't have to be that big, just bigger
    // than the rest"): twice the size of any other room. The big desk at the back facing the door, the chair behind it
    // and two guest chairs, a small meeting table for four, a sofa set on a rug, a safe, a wardrobe, a cooler, a lamp and
    // plants. No terminal comes with it (sold separately); the spot behind the desk is left for one.
    P("desk", mid - 1, back - 1); P("desk", mid, back - 1);
    P("chair", mid, back); P("chair", mid - 1, back - 3); P("chair", mid, back - 3);
    P("table", 1, 2); P("chair", 0, 2); P("chair", 2, 2); P("chair", 1, 1); P("chair", 1, 3);
    P("rugsm", A - 3, 2); P("sofa", A - 2, 1); P("table", A - 2, 2); P("sofa", A - 2, 3);
    P("safe", A - 1, back); P("closet", 0, back); P("cooler", A - 1, 0);
    P("lamp", A - 1, back - 2); P("plant", 0, 0); P("plant", A - 2, back);
  } else if (kind === "office") {
    // a private office: the desk facing the door, its chair behind, a guest chair in front, a lamp, a plant, a sofa
    P("desk", mid, back - 1); P("chair", mid, back); P("chair", mid, back - 2);
    P("lamp", 0, back); P("plant", A - 1, back); P("sofa", A - 1, 1); P("plant", 0, 0);
  } else if (kind === "conference") {
    // a compact table (user, Dec 18: "too big, no chairs"): at most four long, centred, chairs down both sides and at
    // each end, set out together so the chairs never trail the table
    const b = Math.max(2, Math.floor(B / 2));
    const len = Math.max(2, Math.min(3, A - 4)), a0 = Math.max(1, mid - Math.floor(len / 2));
    for (let a = a0; a < a0 + len; a++) { P("chair", a, b - 1); P("table", a, b); P("chair", a, b + 1); }
    P("chair", a0 - 1, b); P("chair", a0 + len, b);
    P("plant", 0, back); P("lamp", A - 1, back);
  } else if (kind === "lounge") {
    P("sofa", mid - 1, back); P("sofa", mid + 1, back); P("table", mid, back - 1); P("tv", mid, 1); P("plant", 0, back);
  } else if (kind === "break") {
    // a break room: a table with chairs round it, a cooler, a VEND KING, a TV, a plant
    const b = Math.max(2, Math.floor(B / 2));
    for (let a = mid - 1; a <= mid + 1; a++) { P("table", a, b); P("chair", a, b - 1); P("chair", a, b + 1); }
    P("cooler", 0, back); P("vending", A - 1, back); P("tv", mid, back); P("plant", 0, 0);
  } else if (kind === "game") {
    // a game room: a pool table in the middle, arcade cabinets along the back, and a sofa
    const b = Math.max(2, Math.floor(B / 2));
    P("pooltable", mid, b); P("pooltable", mid + 1, b);
    for (let a = 1; a < A - 1; a += 2) P("arcade", a, back);
    P("sofa", 0, 1); P("chess", A - 1, 1); P("chair", A - 1, 2);
  } else if (kind === "bar") {
    // a bar: the counter along the back with stools in front, a lamp, a sofa and a low table
    for (let a = 1; a < A - 1; a++) { P("bar", a, back - 1); if (a % 2 === 1) P("stool", a, back - 2); }
    P("lamp", A - 1, back); P("sofa", 0, 1); P("table", 1, 1); P("plant", A - 1, 0);
  } else {
    for (let b = 1; b < B - 1; b += 2) for (let a = 1; a < A - 1; a += 3) { P("desk", a, b); P("chair", a, b + 1); if (staffLeft() > 0) take(); }
    // every bullpen gets a copy machine in its back corner (the office's paperwork happens here)
    P("copier", A - 1, back); P("fax", A - 2, back);
  }
}

/** Floor area in tiles. */
export const suiteArea = (slotId: string) => { const f = suiteFrame(slotId); return f ? f.U * f.D : 0; };
/** A few hours by the work (user, Dec 18: "6H a little long; the more complex layouts 3H max"): an hour per 30 pieces, one to three hours. */
export const buildHours = (pieces: number) => Math.max(1, Math.min(3, Math.ceil(pieces / 30)));
/** While testing, offices go up fast (user, Dec 18: "lets keep building offices pretty short"): 3 to 8 minutes. */
export const BUILD_MAX_MIN = 8;
export const buildMinutes = (pieces: number) => Math.max(3, Math.min(BUILD_MAX_MIN, 2 + Math.ceil(pieces / 10)));
/** The crew's labor, per hour of work. */
export const CREW_HOURLY = 250;

/** What a plan costs: pieces already in the warehouse come up free, the rest at the shop price, plus the crew. */
export function planQuote(slotId: string, planId: PlanId, warehouse: Partial<Record<string, number>>, opts: PlanOptions = {}) {
  const pieces = planPieces(slotId, planId, opts);
  const left = { ...warehouse };
  let goods = 0;
  for (const p of pieces) {
    // chairs, the cash machine and the VEND KING come with every layout (user, Dec 18)
    if (p.type === "chair" || p.type === "atm" || p.type === "vending" || p.type === "payphone" || p.type === "radio") continue;
    if ((left[p.type] ?? 0) > 0) left[p.type] = (left[p.type] ?? 0) - 1;
    else goods += catalogItem(p.type)?.priceFiat ?? 0;
  }
  const hours = planId === "bare" ? 1 : buildHours(pieces.length);
  const fromStore: Partial<Record<string, number>> = {};
  for (const [t, n] of Object.entries(warehouse)) { const used = (n ?? 0) - (left[t] ?? 0); if (used > 0) fromStore[t] = used; }
  return { pieces, goods, labor: hours * CREW_HOURLY, hours, minutes: planId === "bare" ? 1 : buildMinutes(pieces.length), total: goods + hours * CREW_HOURLY, fromStore };
}

/** Piece by piece (user, Dec 20: "we need to be able to enhance our offices piece by piece"): changing to a plan keeps
 *  every piece already standing where the plan wants it (a desk with a terminal still counts as the plan's desk, and
 *  takes the plan's door plate), keeps gear that is in nobody's way, sends only walls and doors the plan drops and
 *  anything on a tile the plan needs back to the warehouse, and builds and charges only what is new. */
export const sameSpot = (plan: { type: string }, built: { type: string }) => plan.type === built.type || (plan.type === "desk" && /^desk/.test(built.type));
export function upgradeQuote(slotId: string, planId: PlanId, built: ReadonlyArray<{ id?: string; type: string; x: number; y: number }>, warehouse: Partial<Record<string, number>>, opts: PlanOptions = {}) {
  const want = planPieces(slotId, planId, opts);
  const keep: Array<{ built: typeof built[number]; plan: PlannedPiece }> = [];
  const add: PlannedPiece[] = [];
  const used = new Set<number>();
  for (const p of want) {
    const i = built.findIndex((b, k) => !used.has(k) && ((b.x === p.x && b.y === p.y && sameSpot(p, b)) || (p.type === "radio" && b.type === "radio" && !want.some((w) => w !== p && w.x === b.x && w.y === b.y))));
    if (i >= 0) { used.add(i); keep.push({ built: built[i], plan: p }); } else add.push(p);
  }
  const needed = new Set(add.map((p) => `${p.x},${p.y}`));
  const removed = built.filter((b, k) => !used.has(k) && (b.type === "wall" || b.type === "wallv" || b.type === "door" || b.type === "doorv" || needed.has(`${b.x},${b.y}`)));
  const stays = built.filter((b, k) => !used.has(k) && !removed.includes(b));
  const wh: Partial<Record<string, number>> = { ...warehouse };
  for (const b of removed) wh[b.type] = (wh[b.type] ?? 0) + 1;
  const left = { ...wh };
  let goods = 0;
  for (const p of add) {
    if (p.type === "chair" || p.type === "atm" || p.type === "vending" || p.type === "payphone" || p.type === "radio") continue;
    if ((left[p.type] ?? 0) > 0) left[p.type] = (left[p.type] ?? 0) - 1;
    else goods += catalogItem(p.type)?.priceFiat ?? 0;
  }
  const fromStore: Partial<Record<string, number>> = {};
  for (const [t, n] of Object.entries(wh)) { const u = (n ?? 0) - (left[t] ?? 0); if (u > 0) fromStore[t] = u; }
  const hours = add.length ? (planId === "bare" ? 1 : buildHours(add.length)) : 0;
  return { keep, add, removed, stays, goods, labor: hours * CREW_HOURLY, hours, minutes: add.length ? buildMinutes(add.length) : 0, total: goods + hours * CREW_HOURLY, fromStore, warehouse: left };
}

/** A plan under construction: which suite, when it started and ends, and what goes up. */
export type PlanJob = { slotId: string; planId: PlanId; startedAt: number; endsAt: number; pieces: PlannedPiece[]; done: number };
/** The last layout ordered, kept so it can be returned (user, Dec 18: "layouts should have refunds for a fee; some layouts may not be liked"). */
export type PlanOrder = { slotId: string; planId: PlanId; at: number; pieces: PlannedPiece[]; paidGoods: number; fromStore: Partial<Record<string, number>> };
/** A returned layout's goods come back less a 20% restocking fee; the crew's hours are not refunded. Pieces that came from your warehouse go back there. */
export const RETURN_FEE = 0.2;
export const refundOf = (o: PlanOrder) => Math.floor(o.paidGoods * (1 - RETURN_FEE));
const ORDER_KEY = "salaryman.suite.order";
export function loadOrder(): PlanOrder | null { try { const o = JSON.parse(localStorage.getItem(ORDER_KEY) ?? "null") as PlanOrder | null; return o && Array.isArray(o.pieces) ? o : null; } catch { return null; } }
export function saveOrder(o: PlanOrder | null): void { try { if (o) localStorage.setItem(ORDER_KEY, JSON.stringify(o)); else localStorage.removeItem(ORDER_KEY); } catch { /* private mode */ } }
/** How many pieces should stand by `now`: spread evenly over the build, the last one at the end. */
export function piecesDue(job: PlanJob, now: number): number {
  if (now >= job.endsAt) return job.pieces.length;
  const span = Math.max(1, jobEnds(job) - job.startedAt);
  return Math.min(job.pieces.length, Math.floor(((now - job.startedAt) / span) * job.pieces.length));
}

/** When a build really finishes: never more than three hours after it started, however old the saved job (user, Dec 18). */
export const jobEnds = (j: { startedAt: number; endsAt: number }) => Math.min(j.endsAt, j.startedAt + BUILD_MAX_MIN * 60_000);
const JOB_KEY = "salaryman.suite.build";
export function loadJob(): PlanJob | null {
  try {
    const j = JSON.parse(localStorage.getItem(JOB_KEY) ?? "null") as PlanJob | null;
    if (!j || typeof j.slotId !== "string" || !Array.isArray(j.pieces)) return null;
    // jobs ordered under the old six-hour rule finish within three (user, Dec 18)
    return { ...j, endsAt: jobEnds(j) };
  } catch { return null; }
}
export function saveJob(j: PlanJob | null): void { try { if (j) localStorage.setItem(JOB_KEY, JSON.stringify(j)); else localStorage.removeItem(JOB_KEY); } catch { /* private mode */ } }

export type SuiteTemplate = { id: string; name: string; planId: PlanId; business?: string; logoImage?: string; /** the PRIME desk team it carries */ deskTeam?: string };
const TPL_KEY = "salaryman.suite.templates";
export function loadTemplates(): SuiteTemplate[] {
  try {
    const raw = JSON.parse(localStorage.getItem(TPL_KEY) ?? "[]") as unknown;
    return Array.isArray(raw) ? (raw as SuiteTemplate[]).filter((t) => t && typeof t.id === "string" && planById(t.planId)).slice(0, 12) : [];
  } catch { return []; }
}
export function saveTemplates(list: SuiteTemplate[]): void { try { localStorage.setItem(TPL_KEY, JSON.stringify(list.slice(0, 12))); } catch { /* private mode */ } }

/** Where the front desk is in a suite: the reception desk and the chair behind it (the RECEPTION plan puts them here). */
export function suiteFrontDesk(slotId: string) {
  const f = suiteFrame(slotId);
  if (!f) return null;
  const side = f.aisle > f.U / 2 ? -1 : 1;
  return { desk: f.at(f.aisle + 2 * side, 2), chair: f.at(f.aisle + 2 * side, 3), facing: f.face };
}

/**
 * Gear spots (user, Dec 18: "additional furniture needs a set layout for that, like bonus furniture; equipment, optional
 * gear"). Every plan keeps places for gear bought at the shops: a cash machine and a VEND KING by the door, a TV where
 * people sit, a safe in the back corner, lockers and a closet along the back wall, coolers, and a terminal on every
 * desk. What waits in the B1 warehouse goes into the free spots when you tell the crew to place it.
 */
export const GEAR_TYPES = ["terminal", "termamber", "termcyan", "termatomic", "termblack", "console", "atm", "vending", "tv", "safebig", "safe", "safesm", "locker", "closet", "cooler", "radio", "stereo", "plant", "lamp", "sofa", "chair", "table", "desk", "rug", "rugsm"] as const;
export function gearSpots(slotId: string, occupied: ReadonlySet<string>): Partial<Record<PieceType, Array<{ x: number; y: number }>>> {
  const f = suiteFrame(slotId);
  if (!f) return {};
  const { U, D, aisle } = f;
  const side = aisle > U / 2 ? -1 : 1;
  const near = side > 0 ? 0 : U - 1; // the door-side wall away from the roomier side
  const far = side > 0 ? U - 1 : 0;
  const taken = new Set(occupied);
  const free = (u: number, v: number) => {
    if (u < 0 || u >= U || v < 0 || v >= D || Math.abs(u - aisle) <= 1) return null;
    const p = f.at(u, v);
    return taken.has(`${p.x},${p.y}`) ? null : p;
  };
  const list = (cands: Array<[number, number]>) => cands.map(([u, v]) => free(u, v)).filter((p): p is { x: number; y: number } => !!p);
  const range = (a: number, b: number) => { const o: number[] = []; for (let i = a; a <= b ? i <= b : i >= b; i += a <= b ? 1 : -1) o.push(i); return o; };
  return {
    atm: list([[aisle - 3 * side, 0], [aisle + 3 * side, 0], [aisle - 4 * side, 0]]),
    vending: list([[aisle - 5 * side, 0], [aisle + 5 * side, 0], [aisle - 6 * side, 0]]),
    tv: list([[far, Math.floor(D / 2)], [near, Math.floor(D / 2)], [far, 1]]),
    safe: list([[far, D - 1], [near, D - 1], [far, D - 2]]),
    safebig: list([[far, D - 1], [near, D - 1], [far, D - 2]]),
    safesm: list([[far, D - 2], [near, D - 2], [far, D - 1], [near, D - 1]]),
    console: list([[far, D - 3], [near, D - 4], [far, D - 5]]),
    locker: list(range(2, Math.min(U - 3, 9)).map((u) => [side > 0 ? u : U - 1 - u, D - 1] as [number, number])),
    closet: list([[near, D - 2], [near, D - 3], [far, D - 3]]),
    cooler: list([[near, 1], [far, 2], [near, Math.floor(D / 2)]]),
    radio: list([[far, 3], [near, 3]]),
    stereo: list([[far, Math.floor(D / 2) + 2], [near, Math.floor(D / 2) + 2], [far, 2]]),
    plant: list([[near, 0], [far, 0], [near, D - 1], [far, D - 1], ...range(1, U - 2).filter((u) => u % 6 === 0).map((u) => [u, D - 1] as [number, number])]),
    lamp: list([[near, 2], [far, 4], [near, D - 4]]),
    rug: list([[near + 5 * side, Math.floor(D / 2)], [far - 5 * side, Math.floor(D / 2)], [near + 5 * side, D - 4]]),
    rugsm: list([[aisle + 4, 2], [aisle - 4, 2], [far - 3 * side, D - 3], [near + 3 * side, D - 3]]),
    sofa: list(range(3, D - 3).filter((v) => v % 3 === 0).map((v) => [near, v] as [number, number])),
    table: list(range(3, D - 3).filter((v) => v % 3 === 0).map((v) => [near + side, v] as [number, number])),
    chair: list(range(4, D - 4).map((v) => [near + 2 * side, v] as [number, number])),
    desk: list(range(5, D - 4).filter((v) => v % 3 === 2).map((v) => [near + 3 * side, v] as [number, number])),
  };
}

/** What the crew will put where: each warehouse piece into the next free spot for its kind; terminals onto bare desks. */
export function gearPlan(slotId: string, built: ReadonlyArray<{ type: string; x: number; y: number }>, warehouse: Partial<Record<string, number>>) {
  const occupied = new Set(built.map((p) => `${p.x},${p.y}`));
  const spots = gearSpots(slotId, occupied);
  const place: PlannedPiece[] = [];
  const upgrade: Array<{ x: number; y: number; piece: string }> = [];
  // the best terminals go on first, onto bare desks (the station stands on its own)
  const desks = built.filter((d) => d.type === "desk");
  for (const t of ["termblack", "termatomic", "termcyan", "termamber", "terminal"]) { let n = warehouse[t] ?? 0; while (n > 0 && desks.length) { const d = desks.shift()!; upgrade.push({ x: d.x, y: d.y, piece: t }); n--; } }
  // a radio or a TV goes where people sit or work (user, Dec 18: "items require furniture"): beside a sofa, table or desk first
  const seats = built.filter((b) => ["sofa", "table", "desk", "deskterm", "deskamber", "deskcyan", "deskatomic", "deskblack", "chair"].includes(b.type));
  const f = suiteFrame(slotId);
  const inside = (x: number, y: number) => !!f && x > f.rect.x0 && x < f.rect.x1 && y > f.rect.y0 && y < f.rect.y1;
  const beside: Array<{ x: number; y: number }> = [];
  for (const s of seats) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = s.x + dx, y = s.y + dy; if (inside(x, y) && !occupied.has(`${x},${y}`) && !beside.some((b) => b.x === x && b.y === y)) beside.push({ x, y }); }
  for (const t of GEAR_TYPES) {
    if (/^term/.test(t)) continue;
    let n = warehouse[t] ?? 0;
    for (const p of [...(t === "radio" || t === "tv" || t === "stereo" ? beside : []), ...(spots[t] ?? [])]) {
      if (n <= 0) break;
      const k = `${p.x},${p.y}`;
      if (occupied.has(k)) continue;
      occupied.add(k); place.push({ type: t, ...p }); n--;
    }
  }
  return { place, upgrade, leftover: Object.entries(warehouse).reduce((s, [t, n]) => s + (n ?? 0), 0) - place.length - upgrade.length };
}

/** Where a planned piece sits, said plainly ("BESIDE THE SOFA", "BY THE DOOR", "BACK WALL"). */
export function whereInSuite(slotId: string, built: ReadonlyArray<{ type: string; x: number; y: number }>, p: { x: number; y: number }): string {
  const next = built.find((b) => Math.abs(b.x - p.x) + Math.abs(b.y - p.y) === 1 && ["sofa", "table", "desk", "deskterm", "deskamber", "deskcyan", "deskatomic", "deskblack", "chair", "bed"].includes(b.type));
  if (next) return `BESIDE THE ${/^desk/.test(next.type) ? "DESK" : next.type.toUpperCase()}`;
  const f = suiteFrame(slotId);
  if (!f) return "";
  const door = f.at(f.aisle, -1);
  const d = Math.abs(p.x - door.x) + Math.abs(p.y - door.y);
  return d <= 6 ? "BY THE DOOR" : d >= Math.max(f.U, f.D) - 2 ? "BACK OF THE SUITE" : "MIDDLE OF THE ROOM";
}
/** A free floor tile inside the suite, for moving a piece by hand. */
export function freeInSuite(slotId: string, built: ReadonlyArray<{ x: number; y: number }>, x: number, y: number): boolean {
  const f = suiteFrame(slotId);
  return !!f && x > f.rect.x0 && x < f.rect.x1 && y > f.rect.y0 && y < f.rect.y1 && !built.some((b) => b.x === x && b.y === y);
}

/** The receptionist's place in any layout: the desk nearest the door, and the seat behind it, away from the door. */
/** A hired assistant's own desk (user, Dec 18: offices sized by title): an assistant is a manager, so the first ones
 * take the desks in rooms plated OFFICE (one room wide), then bullpen desks; never the front desk or the owner's
 * CEO · OWNER office. Returns the seat beside that desk (its chair if one stands there), facing the desk. */
export function staffSeat(slotId: string, built: ReadonlyArray<{ type: string; x: number; y: number; plate?: string }>, nth: number) {
  const f = suiteFrame(slotId);
  if (!f) return null;
  const front = receptionSpot(slotId, built);
  const plates = built.filter((b) => b.plate);
  const near = (d: { x: number; y: number }, kind: string) => plates.filter((p) => p.plate === kind).reduce((m, p) => Math.min(m, Math.abs(p.x - d.x) + Math.abs(p.y - d.y)), 99);
  const desks = built.filter((b) => /^desk/.test(b.type) && !(front && b.x === front.desk.x && b.y === front.desk.y))
    // never the CEO's own desk; a small layout with no plated rooms has only open desks, all free to use
    .filter((d) => near(d, "CEO · OWNER") >= Math.min(near(d, "OFFICE"), near(d, "BULLPEN"), near(d, "OPEN DESKS")))
    .sort((a, b) => near(a, "OFFICE") - near(b, "OFFICE") || a.y - b.y || a.x - b.x);
  const d = desks[nth];
  if (!d) return null;
  const solid = new Set(built.filter((b) => b.type !== "chair" && b.type !== "rug" && b.type !== "rugsm").map((b) => `${b.x},${b.y}`));
  const chairs = new Set(built.filter((b) => b.type === "chair").map((b) => `${b.x},${b.y}`));
  const options = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => ({ x: d.x + dx, y: d.y + dy })).filter((p) => !solid.has(`${p.x},${p.y}`) && p.x >= f.rect.x0 && p.x <= f.rect.x1 && p.y >= f.rect.y0 && p.y <= f.rect.y1);
  if (!options.length) return null;
  const seat = options.find((p) => chairs.has(`${p.x},${p.y}`)) ?? options[0];
  const facing = seat.y > d.y ? "n" : seat.y < d.y ? "s" : seat.x > d.x ? "w" : "e";
  return { desk: d, chair: seat, facing: facing as "n" | "s" | "e" | "w" };
}

export function receptionSpot(slotId: string, built: ReadonlyArray<{ type: string; x: number; y: number }>) {
  const f = suiteFrame(slotId);
  if (!f) return null;
  const door = f.at(f.aisle, -1);
  const desks = built.filter((b) => /^desk/.test(b.type));
  if (!desks.length) return null;
  const d = desks.reduce((a, b) => (Math.abs(b.x - door.x) + Math.abs(b.y - door.y) < Math.abs(a.x - door.x) + Math.abs(a.y - door.y) ? b : a));
  const solid = new Set(built.filter((b) => b.type !== "chair" && b.type !== "rug" && b.type !== "rugsm").map((b) => `${b.x},${b.y}`));
  const options = [[0, 1], [0, -1], [1, 0], [-1, 0]].map(([dx, dy]) => ({ x: d.x + dx, y: d.y + dy })).filter((p) => !solid.has(`${p.x},${p.y}`) && p.x >= f.rect.x0 && p.x <= f.rect.x1 && p.y >= f.rect.y0 && p.y <= f.rect.y1);
  if (!options.length) return null;
  const seat = options.reduce((a, b) => (Math.abs(b.x - door.x) + Math.abs(b.y - door.y) > Math.abs(a.x - door.x) + Math.abs(a.y - door.y) ? b : a));
  // she faces the desk (and the door beyond it)
  const facing = seat.y > d.y ? "n" : seat.y < d.y ? "s" : seat.x > d.x ? "w" : "e";
  return { desk: d, chair: seat, facing: facing as "n" | "s" | "e" | "w" };
}
