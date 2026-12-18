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
import { catalogItem, type PieceType, type Rect } from "./build";
import { PLATE, unitGeom } from "./tower-floors";

export type PlanId = "bare" | "open-office" | "reception" | "lounge" | "team" | "executive" | "conference" | "showroom";
export type PlannedPiece = { type: PieceType; x: number; y: number };
export type SuitePlan = { id: PlanId; name: string; blurb: string };

export const PLANS: readonly SuitePlan[] = [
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
export type PlanOptions = { staff?: number };
export function planPieces(slotId: string, planId: PlanId, opts: PlanOptions = {}): PlannedPiece[] {
  const f = suiteFrame(slotId);
  if (!f || planId === "bare") return [];
  const { U, D, aisle } = f;
  const out: PlannedPiece[] = [];
  const seen = new Set<string>();
  const put = (type: PieceType, u: number, v: number) => {
    if (u < 0 || u >= U || v < 0 || v >= D) return;
    if (Math.abs(u - aisle) <= 1 && type !== "door" && type !== "wall") return; // the aisle from the door stays clear
    const p = f.at(u, v);
    const k = `${p.x},${p.y}`;
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ type, ...p });
  };
  const side = aisle > U / 2 ? -1 : 1; // which way from the aisle has more room
  const far = side > 0 ? U - 1 : 0;
  if (planId === "open-office") {
    for (let v = 3; v < D - 2; v += 3) for (let u = 1; u < U - 1; u += 3) { put("desk", u, v); put("chair", u, v + 1); }
    put("plant", 0, D - 1); put("plant", U - 1, D - 1); put("cooler", aisle + 2 * side, D - 1); put("lamp", far, 0);
  } else if (planId === "reception") {
    const wallV = Math.max(4, D - Math.max(4, Math.floor(D * 0.4)));
    if (D >= 7) for (let u = 0; u < U; u++) put(u === aisle ? "door" : "wall", u, wallV);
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
    if (D >= 8) for (let u = 0; u < U; u++) put(u === aisle ? "door" : "wall", u, wallV);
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
    for (let u = start, n = 0; u < U - 2 && n < 12; u++) { if (Math.abs(u - aisle) <= 1) continue; put("table", u, mid); put("chair", u, mid - 1); put("chair", u, mid + 1); n++; }
    put("lamp", 0, mid); put("lamp", U - 1, mid); put("radio", far, D - 1); put("plant", 0, D - 1); put("plant", U - 1, D - 1); put("cooler", far, 0);
  } else if (planId === "showroom") {
    put("desk", aisle + 2 * side, 1); put("chair", aisle + 2 * side, 2);
    for (let v = 2; v < D - 1; v += 4) { put("sofa", 0, v); put("sofa", U - 1, v); put("plant", 0, v + 2); put("plant", U - 1, v + 2); }
    for (let u = 3; u < U - 3; u += 6) { put("lamp", u, D - 1); put("plant", u + 2, D - 1); }
  } else if (planId === "lounge") {
    for (let v = 3; v < D - 1; v += 4) { put("sofa", aisle + 2 * side, v); put("table", aisle + 3 * side, v); put("sofa", aisle + 4 * side, v); }
    put("radio", far, D - 1); put("lamp", 0, 0); put("lamp", U - 1, 0); put("lamp", far, D - 1 - 1); put("plant", 0, D - 1); put("plant", U - 1, D - 1);
  }
  const order = (t: PieceType) => (t === "wall" || t === "door" ? 0 : 1);
  return out.sort((a, b) => order(a.type) - order(b.type));
}

/** Floor area in tiles. */
export const suiteArea = (slotId: string) => { const f = suiteFrame(slotId); return f ? f.U * f.D : 0; };
/** A few hours by the space: about an hour per 80 tiles, one to six hours. */
export const buildHours = (slotId: string) => Math.max(1, Math.min(6, Math.ceil(suiteArea(slotId) / 80)));
/** The crew's labor, per hour of work. */
export const CREW_HOURLY = 250;

/** What a plan costs: pieces already in the warehouse come up free, the rest at the shop price, plus the crew. */
export function planQuote(slotId: string, planId: PlanId, warehouse: Partial<Record<string, number>>, opts: PlanOptions = {}) {
  const pieces = planPieces(slotId, planId, opts);
  const left = { ...warehouse };
  let goods = 0;
  for (const p of pieces) {
    if ((left[p.type] ?? 0) > 0) left[p.type] = (left[p.type] ?? 0) - 1;
    else goods += catalogItem(p.type)?.priceFiat ?? 0;
  }
  const hours = planId === "bare" ? 1 : buildHours(slotId);
  return { pieces, goods, labor: hours * CREW_HOURLY, hours, total: goods + hours * CREW_HOURLY };
}

/** A plan under construction: which suite, when it started and ends, and what goes up. */
export type PlanJob = { slotId: string; planId: PlanId; startedAt: number; endsAt: number; pieces: PlannedPiece[]; done: number };
/** How many pieces should stand by `now`: spread evenly over the build, the last one at the end. */
export function piecesDue(job: PlanJob, now: number): number {
  if (now >= job.endsAt) return job.pieces.length;
  const span = Math.max(1, job.endsAt - job.startedAt);
  return Math.min(job.pieces.length, Math.floor(((now - job.startedAt) / span) * job.pieces.length));
}

const JOB_KEY = "salaryman.suite.build";
export function loadJob(): PlanJob | null {
  try {
    const j = JSON.parse(localStorage.getItem(JOB_KEY) ?? "null") as PlanJob | null;
    return j && typeof j.slotId === "string" && Array.isArray(j.pieces) ? j : null;
  } catch { return null; }
}
export function saveJob(j: PlanJob | null): void { try { if (j) localStorage.setItem(JOB_KEY, JSON.stringify(j)); else localStorage.removeItem(JOB_KEY); } catch { /* private mode */ } }

export type SuiteTemplate = { id: string; name: string; planId: PlanId; business?: string; logoImage?: string };
const TPL_KEY = "salaryman.suite.templates";
export function loadTemplates(): SuiteTemplate[] {
  try {
    const raw = JSON.parse(localStorage.getItem(TPL_KEY) ?? "[]") as unknown;
    return Array.isArray(raw) ? (raw as SuiteTemplate[]).filter((t) => t && typeof t.id === "string" && planById(t.planId)).slice(0, 12) : [];
  } catch { return []; }
}
export function saveTemplates(list: SuiteTemplate[]): void { try { localStorage.setItem(TPL_KEY, JSON.stringify(list.slice(0, 12))); } catch { /* private mode */ } }

/** Where the front desk is in a suite: the reception desk and the chair behind it (the RECEPTION plan puts them here). */
export function frontDesk(slotId: string) {
  const f = suiteFrame(slotId);
  if (!f) return null;
  const side = f.aisle > f.U / 2 ? -1 : 1;
  return { desk: f.at(f.aisle + 2 * side, 2), chair: f.at(f.aisle + 2 * side, 3), facing: f.face };
}
