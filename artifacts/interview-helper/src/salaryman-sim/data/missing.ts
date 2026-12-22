/**
 * MISSING PERSONS (user, Dec 22: "kidnaps, disappearance, missing persons"), part of OFFICE POLITICS. Now and then someone
 * from the tower does not come home. Jiro's family takes people for money and lets them go once their kin pay; UMBRA takes
 * them and they are never seen again; some just walk off and come back. Whoever is taken is held in a storeroom upstairs,
 * and people hear things: each day the word narrows down the floor. It all runs from the clock, so every player sees the
 * same cases; whoever gets there first brings them home. What happens to them in there is never shown.
 */
import { ROSTER, type RosterNpc } from "./roster";

export type Taker = "family" | "umbra" | "self";
export type MissingCase = { id: string; person: RosterNpc; by: Taker; floorId: string; start: number; end: number };
export const MISSING_FROM_DAY = 355; // Dec 22, 2026
export const HOLD_MS = 72 * 3_600_000;
const DAY = 86_400_000, EPOCH = Date.UTC(2026, 0, 1);
/** Work floors upstairs with a storeroom; nobody is held where families live. */
export const HOLD_FLOORS = ["02", "03", "04", "05", "06", "07"] as const;
export const FOUND_KEY = "salaryman.sim.found";
export const REWARD = 900;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const STAFF = ROSTER.filter((n) => n.rank === "staff" || n.rank === "shift-lead");
let cache: { hour: number; list: MissingCase[] } | null = null;
/** Every case so far, oldest first. Nobody is taken twice. */
export function missingCases(now: number): MissingCase[] {
  const hour = Math.floor(now / 3_600_000);
  if (cache?.hour === hour) return cache.list;
  const list: MissingCase[] = [], taken = new Set<string>();
  for (let d = MISSING_FROM_DAY; d <= Math.floor((now - EPOCH) / DAY); d++) {
    if (d !== MISSING_FROM_DAY && hash(`gone:${d}`) >= 0.35) continue;
    const start = EPOCH + d * DAY + Math.floor(hash(`h:${d}`) * 12) * 3_600_000;
    if (start > now) continue;
    const person = STAFF[Math.floor(hash(`who:${d}`) * STAFF.length)];
    if (taken.has(person.id)) continue;
    taken.add(person.id);
    const r = hash(`by:${d}`);
    list.push({ id: `m${d}`, person, by: r < 0.5 ? "family" : r < 0.8 ? "umbra" : "self", floorId: HOLD_FLOORS[Math.floor(hash(`fl:${d}`) * HOLD_FLOORS.length)], start, end: start + HOLD_MS });
  }
  cache = { hour, list };
  return list;
}
export const FOUND: Set<string> = new Set();
export function loadFound(): void { try { const v = JSON.parse(localStorage.getItem(FOUND_KEY) ?? "[]"); if (Array.isArray(v)) for (const x of v) if (typeof x === "string") FOUND.add(x); } catch { /* none */ } }
export function markFound(id: string): void { FOUND.add(id); try { localStorage.setItem(FOUND_KEY, JSON.stringify([...FOUND])); } catch { /* private mode */ } }

export type Status = "missing" | "found" | "ransomed" | "never" | "back";
export function statusOf(c: MissingCase, now: number): Status {
  if (FOUND.has(c.id)) return "found";
  if (now < c.end) return "missing";
  return c.by === "umbra" ? "never" : c.by === "family" ? "ransomed" : "back";
}
/** Who is not walking the tower right now: held, off on their own, or gone for good. */
export function goneNow(now: number): Set<string> {
  return new Set(missingCases(now).filter((c) => { const s = statusOf(c, now); return s === "missing" || s === "never"; }).map((c) => c.person.id));
}
/** Someone held on this floor right now. */
export const heldOn = (floorId: string, now: number): MissingCase | null =>
  missingCases(now).find((c) => c.floorId === floorId && c.by !== "self" && statusOf(c, now) === "missing") ?? null;
/** What people say, narrowing by the day. */
export function clue(c: MissingCase, now: number): string {
  const s = statusOf(c, now), first = c.person.name.split(" ")[0].toUpperCase();
  if (s === "found") return `${first} IS HOME SAFE.`;
  if (s === "ransomed") return `THE FAMILY WAS PAID. ${first} IS BACK AND SAYS NOTHING.`;
  if (s === "never") return "NOBODY ASKS ANYMORE.";
  if (s === "back") return `${first} CAME BACK. NEEDED AIR, APPARENTLY.`;
  if (c.by === "self") return "A PACKED BAG IS GONE FROM THE LOCKER.";
  const i = HOLD_FLOORS.indexOf(c.floorId as (typeof HOLD_FLOORS)[number]), h = (now - c.start) / 3_600_000;
  if (h < 12) return "LAST SEEN AT THE BACK CORRIDOR, WITH TWO PEOPLE NOBODY KNEW.";
  if (h < 36) { const a = i < 3 ? 0 : 3; return `SOMEONE HEARD KNOCKING IN A STOREROOM. FLOORS ${HOLD_FLOORS[a]} TO ${HOLD_FLOORS[a + 2]}.`; }
  return `KNOCKING IN THE STOREROOM ON FLOOR ${c.floorId}.`;
}
/** For the news: cases of the last week, newest first. */
export const missingList = (now: number, max = 5): MissingCase[] => missingCases(now).filter((c) => now - c.start < 7 * DAY).slice(-max).reverse();
