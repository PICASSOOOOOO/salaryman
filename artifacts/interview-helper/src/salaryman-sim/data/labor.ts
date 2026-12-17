// Debt servitude, first step (user, Dec 16: "forced labor on the building itself, paying off debt to society and to the
// bank"). A player in debt can tell the Banco Ombra agent they will work it off: they join the Shadow Tower cleaning
// detail, and every piece of TRASH they bin goes against the debt at the crew rate instead of the ƒ2 tip. Electrical,
// water, painting, light bulbs, elevators, moving, shipping, security, construction and design details come later.
export const CREW_RATE = 15;               // ƒ off the debt per piece binned on detail
export const DETAIL_LITTER_MS = 45_000;    // on detail the floors get dirty faster (there is always work)
export const DETAIL_LAPSE_MS = 3_600_000;  // an hour without binning anything and the detail lapses (the agent returns)
export const LABOR_KEY = "salaryman.sim.labor";
export type Detail = { since: number; lastWork: number; paid: number };

export function loadDetail(): Detail | null {
  try { const d = JSON.parse(localStorage.getItem(LABOR_KEY) ?? "null"); return d && typeof d.since === "number" ? d : null; } catch { return null; }
}
export function saveDetail(d: Detail | null) { try { if (d) localStorage.setItem(LABOR_KEY, JSON.stringify(d)); else localStorage.removeItem(LABOR_KEY); } catch { /* private mode */ } }
export const onDetail = (d: Detail | null, now: number) => !!d && now - d.lastWork < DETAIL_LAPSE_MS;

// a record draws the collectors: they come back sooner and swing more readily with every offense on file
export const returnAfterMs = (baseMs: number, offenses: number) => Math.round(baseMs / (1 + Math.max(0, offenses)));
export const swingBonus = (offenses: number) => Math.min(0.3, 0.1 * Math.max(0, offenses));
