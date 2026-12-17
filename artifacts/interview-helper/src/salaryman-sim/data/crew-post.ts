/**
 * Signing on to a crew (user, Dec 17: labor is finite and there are openings for players): from CLASSIFIEDS a player
 * takes one of the crews' open posts. While on a crew, every CLASSIFIEDS job pays 25% more and its time counts three
 * times over against the building's backlog (you are filling a post the crews cannot), and fixing hall lamps counts
 * double. One post at a time; LEAVE THE POST gives it up. Saved with the account save.
 */
export const POST_KEY = "salaryman.sim.post";
export type CrewPost = { unitName: string; title: string; since: number };
export const CREW_PAY_BONUS = 0.25;
export const CREW_HOURS_FACTOR = 3;
export function loadPost(): CrewPost | null {
  try {
    const o = JSON.parse(localStorage.getItem(POST_KEY) ?? "null") as Partial<CrewPost> | null;
    return o && typeof o.unitName === "string" && typeof o.title === "string" && typeof o.since === "number" ? { unitName: o.unitName, title: o.title, since: o.since } : null;
  } catch { return null; }
}
export function savePost(p: CrewPost | null): void {
  try { if (p) localStorage.setItem(POST_KEY, JSON.stringify(p)); else localStorage.removeItem(POST_KEY); } catch { /* private mode */ }
}
/** What a job pays on a crew. */
export const crewWage = (wage: number, onCrew: boolean) => (onCrew ? Math.round(wage * (1 + CREW_PAY_BONUS)) : wage);
/** Hours a finished job counts against the backlog. */
export const crewHours = (minutes: number, onCrew: boolean) => (onCrew ? (minutes / 60) * CREW_HOURS_FACTOR : 0);
