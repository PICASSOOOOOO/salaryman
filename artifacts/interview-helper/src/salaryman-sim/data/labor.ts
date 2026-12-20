// Debt servitude, first step (user, Dec 16: "forced labor on the building itself, paying off debt to society and to the
// bank"). A player in debt can tell the Banco Ombra agent they will work it off: they join the Shadow Tower cleaning
// detail, and every piece of TRASH they bin goes against the debt at the crew rate instead of the ƒ2 tip. Electrical,
// water, painting, light bulbs, elevators, moving, shipping, security, construction and design details come later.
export const CREW_RATE = 15;               // ƒ off the debt per piece binned on detail
export const DETAIL_LITTER_MS = 45_000;    // on detail the floors get dirty faster (there is always work)
export const DETAIL_LAPSE_MS = 3_600_000;  // an hour without binning anything and the detail lapses (the agent returns)
export const LABOR_KEY = "salaryman.sim.labor";
export type Detail = { since: number; lastWork: number; paid: number; /** ƒ of work still owed to society: a sentence, not a choice */ sentence?: number };
// from the third theft offense security stops taking cash: the fine becomes a sentence served on the crews, and
// security holds your elevator pass until it is worked off (the stairs stay open: it is not a cell)
export const SENTENCE_FROM_OFFENSE = 3;

export function loadDetail(): Detail | null {
  try { const d = JSON.parse(localStorage.getItem(LABOR_KEY) ?? "null"); return d && typeof d.since === "number" ? d : null; } catch { return null; }
}
export function saveDetail(d: Detail | null) { try { if (d) localStorage.setItem(LABOR_KEY, JSON.stringify(d)); else localStorage.removeItem(LABOR_KEY); } catch { /* private mode */ } }
export const onDetail = (d: Detail | null, now: number) => !!d && ((d.sentence ?? 0) > 0 || now - d.lastWork < DETAIL_LAPSE_MS);
export const sentenceLeft = (d: Detail | null) => Math.max(0, d?.sentence ?? 0);

// a record draws the collectors: they come back sooner and swing more readily with every offense on file
export const returnAfterMs = (baseMs: number, offenses: number) => Math.round(baseMs / (1 + Math.max(0, offenses)));
export const swingBonus = (offenses: number) => Math.min(0.3, 0.1 * Math.max(0, offenses));

// Light bulb crew (second detail): dead lamps turn up on a floor in proportion to how neglected the building is.
// Fixing one counts as work against the building's backlog (the lights come back up), and pays: ƒ40 off the debt on
// the detail, or a ƒ10 tip and XP for anyone else who bothers.
export const BULB_DEBT = 40;
export const BULB_TIP = 10;
export const BULB_XP = 10;
export const BULB_HOURS = 0.5;              // each fix is half an hour of work against the backlog
export const deadLamps = (care: number, detail: boolean) => Math.max(0, Math.round((1 - care) * 12)) + (detail ? 4 : 0);
export const WORK_KEY = "salaryman.sim.workhours";
export function hoursToday(day: number): number {
  try { const r = JSON.parse(localStorage.getItem(WORK_KEY) ?? "null"); return r && r.day === day ? Number(r.hours) || 0 : 0; } catch { return 0; }
}
export function addHours(day: number, h: number): number {
  const total = hoursToday(day) + h;
  try { localStorage.setItem(WORK_KEY, JSON.stringify({ day, hours: total })); } catch { /* private mode */ }
  return total;
}

// Water crew (third detail): leaking pipes break out of the wall service cavities as the building is neglected. A
// fix is three quarters of an hour against the backlog and pays more than a bulb (wet work): ƒ60 off the debt on the
// detail, or a ƒ15 tip and XP for anyone else.
export const LEAK_DEBT = 60;
export const LEAK_TIP = 15;
export const LEAK_XP = 12;
export const LEAK_HOURS = 0.75;
export const leakingPipes = (care: number, detail: boolean) => Math.max(0, Math.round((1 - care) * 6)) + (detail ? 3 : 0);

// Painting crew (fourth detail): tags and scuffs go up on the walls as the building is neglected (the camps and
// thieves leave their marks). Painting one over is half an hour against the backlog: ƒ35 off the debt on the detail,
// or a ƒ8 tip and XP for anyone else.
export const PAINT_DEBT = 35;
export const PAINT_TIP = 8;
export const PAINT_XP = 8;
export const PAINT_HOURS = 0.5;
export const taggedWalls = (care: number, detail: boolean) => Math.max(0, Math.round((1 - care) * 10)) + (detail ? 4 : 0);

// Moving crew (fifth detail): staged crates in the B1 yard wait to be carried up to a lobby shop. Lift one, ride the
// service elevator up and hand it over at that shop's counter: the shop is restocked, ƒ90 off the debt on the detail
// (the longest job), or a ƒ20 tip and XP for anyone else.
export const HAUL_DEBT = 90;
export const HAUL_TIP = 20;
export const HAUL_XP = 15;
export const HAUL_HOURS = 1;
export const CRATE_PREFIX = "CRATE FOR ";
export const crateFor = (brand: string) => `${CRATE_PREFIX}${brand}`;
export const crateBrand = (item: string | null | undefined) => (item?.startsWith(CRATE_PREFIX) ? item.slice(CRATE_PREFIX.length) : null);

// Elevator crew (sixth detail): call panels by the lounges fault out as the building is neglected (a red fault lamp).
// Resetting one is three quarters of an hour against the backlog: ƒ50 off the debt on the detail, or a ƒ12 tip and XP.
export const LIFT_DEBT = 50;
export const LIFT_TIP = 12;
export const LIFT_XP = 10;
export const LIFT_HOURS = 0.75;
/** Engineering (Star Citizen's 4.5, Dec 20 notes): blown fuse boxes on the power riser's branch circuits. */
export const FUSE_DEBT = 55;
export const FUSE_TIP = 14;
export const FUSE_XP = 12;
export const FUSE_HOURS = 0.75;
export const blownFuses = (care: number, detail: boolean) => Math.max(0, Math.round((1 - care) * 6)) + (detail ? 2 : 0);
export const faultedPanels = (care: number, detail: boolean) => Math.max(0, Math.round((1 - care) * 5)) + (detail ? 2 : 0);

/**
 * Air filtration (user, Dec 19: "gas vehicles are 3-5 times more expensive because of the indoor pollution, but the
 * tower has special air filtration systems that need to be maintained, and so it takes care of the exhaust"): filter
 * units along the floor clog as the building is neglected and as gas engines run on the floor (crews' gas cargo trucks,
 * gas scooters). Cleaning one is crew work like the pipes and the lamps.
 */
export const AIR_DEBT = 45;
export const AIR_TIP = 12;
export const AIR_XP = 10;
export const AIR_HOURS = 0.5;
export const cloggedFilters = (care: number, detail: boolean, gasEngines: number) =>
  Math.max(0, Math.round((1 - care) * 5)) + Math.min(4, Math.max(0, gasEngines)) + (detail ? 2 : 0);
