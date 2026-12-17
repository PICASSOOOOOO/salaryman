/**
 * The tower's people come and go, and every change has a story that is logged: sickness, quitting over a
 * quirk, violence, an adventure that never ended, a natural death. Replacements are hired after a gap, so
 * the NPCs alone keep every unit running. Deterministic by day, so the log can be rebuilt and audited.
 */
import { ROSTER, hire, type RosterNpc } from "./roster";

export type Cause = "sickness" | "quirk" | "violence" | "adventure" | "death" | "promotion";
export type LogEntry = { day: number; npcId: string; name: string; unitId: string; cause: Cause; story: string; returnsOn: number | null; replacementId: string | null };

function unit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
const has = (n: RosterNpc, t: string) => n.personality.traits.includes(t as never);

/** Chances per person per day (tuned so a unit of 5 loses someone for a few days every couple of weeks). */
const P = { sickness: 0.012, quirk: 0.0012, violence: 0.0006, adventure: 0.0005, death: 0.0001 };
const SICK = ["came down with a fever", "threw out their back lifting crates", "lost their voice for days", "caught the night-shift cough", "ate something from the vending machine that did not agree"];
const QUIRK = ["stormed out after an argument over a missed lunch break", "quit over the colour of the new uniform", "walked off when the radio played the same ad nine times", "resigned after being passed over for a seat by the window", "left to follow a rumour about a hidden garden on the roof"];
const FIGHT = ["was hurt in a fight in the basement yard", "got into it with a rival's staff over a stolen order", "was beaten up after a card game went wrong"];
const ADV = ["set out to find the lighthouse town they keep talking about", "took a freight elevator down past the last basement and has not been seen", "joined a salvage crew heading into the flooded districts"];
const DEATH = ["died in their sleep, peacefully, after a long night shift", "was lost in a fire in the lower levels", "collapsed on the stairs and could not be revived"];

const pick = <T,>(l: readonly T[], s: string) => l[Math.floor(unit(s) * l.length)];
const HIRE_DELAY_DAYS = (id: string, day: number) => 3 + Math.floor(unit(`${id}:delay:${day}`) * 8);

export type Workforce = { people: Map<string, RosterNpc>; log: LogEntry[]; away: Map<string, number>; pending: { day: number; unitId: string; unitName: string; rank: RosterNpc["rank"]; title: string; reportsTo: string | null }[]; hires: number };
export function startWorkforce(): Workforce {
  return { people: new Map(ROSTER.map((n) => [n.id, n])), log: [], away: new Map(), pending: [], hires: 0 };
}
/** Advance one day. Mutates and returns the new log entries. */
/** The maintenance crews: the units whose work keeps the building cared for. */
export const CREW_UNITS = ["disaster-response", "construction", "power", "power-station", "water", "water-pumping", "plumbing-department", "lift-crew", "systems"];
export const crewSlug = (unitId: string) => unitId.replace(/^[0-9B]+[0-9]?-/, "");
export const isCrewUnit = (unitId: string) => CREW_UNITS.includes(crewSlug(unitId));
/**
 * Labor is finite (user, Dec 17): from this day (Dec 17, 2026) the city outside sends the tower about four new hires
 * in five days, while about one person a day leaves. Shops fill their posts first; the crews come last. So the tower
 * is always looking to hire, open posts pile up slowly, and the crews have a harder and harder time keeping their
 * quota. Those open posts are the openings players can sign on to.
 */
export const LABOR_LIMIT_FROM = 350;
export const HIRES_PER_DAY = 0.8;
export function stepDay(w: Workforce, day: number): LogEntry[] {
  const out: LogEntry[] = [];
  // the sick come back, and open posts get filled, as far as the labor pool allows
  for (const [id, back] of [...w.away]) if (back <= day) w.away.delete(id);
  const due = w.pending.filter((x) => x.day <= day).sort((a, b) => Number(isCrewUnit(a.unitId)) - Number(isCrewUnit(b.unitId)) || a.day - b.day);
  const canHire = day < LABOR_LIMIT_FROM ? due.length : unit(`labor:${day}`) < HIRES_PER_DAY ? 1 : 0;
  const filled = due.slice(0, canHire);
  for (const p of filled) {
    const npc = hire(p.unitId, p.rank, p.title, ++w.hires, p.reportsTo, p.unitName);
    w.people.set(npc.id, npc);
    const last = [...w.log].reverse().find((e) => e.unitId === p.unitId && e.replacementId === null && e.cause !== "sickness");
    if (last) last.replacementId = npc.id;
  }
  w.pending = w.pending.filter((x) => !filled.includes(x));
  for (const n of [...w.people.values()]) {
    if (n.rank === "director" || w.away.has(n.id)) continue;
    const r = unit(`${n.id}:${day}`);
    const mult = (c: Cause) => (c === "violence" || c === "adventure") && has(n, "reckless") ? 4 : c === "quirk" && (has(n, "restless") || has(n, "vain") || has(n, "stubborn")) ? 3 : 1;
    let cause: Cause | null = null, acc = 0;
    for (const c of ["sickness", "quirk", "violence", "adventure", "death"] as const) { acc += P[c] * mult(c); if (r < acc) { cause = c; break; } }
    if (!cause) continue;
    let story: string, returnsOn: number | null = null;
    if (cause === "sickness") { returnsOn = day + 2 + Math.floor(unit(`${n.id}:sick:${day}`) * 5); w.away.set(n.id, returnsOn); story = `${n.name} ${pick(SICK, `${n.id}:s:${day}`)} and is off until day ${returnsOn}.`; }
    else if (cause === "quirk") story = `${n.name} (${n.personality.traits.join(", ")}) ${pick(QUIRK, `${n.id}:q:${day}`)}.`;
    else if (cause === "violence") story = `${n.name} ${pick(FIGHT, `${n.id}:v:${day}`)} and did not come back.`;
    else if (cause === "adventure") story = `${n.name} ${pick(ADV, `${n.id}:a:${day}`)}.`;
    else story = `${n.name} ${pick(DEATH, `${n.id}:d:${day}`)}. ${n.unitName} is one person short.`;
    const entry: LogEntry = { day, npcId: n.id, name: n.name, unitId: n.unitId, cause, story, returnsOn, replacementId: null };
    out.push(entry);
    if (cause !== "sickness") {
      w.people.delete(n.id);
      // the work still needs doing: open the post again after a gap
      w.pending.push({ day: day + HIRE_DELAY_DAYS(n.id, day), unitId: n.unitId, unitName: n.unitName, rank: n.rank, title: n.title, reportsTo: n.reportsTo });
    }
  }
  w.log.push(...out);
  return out;
}
export const headcount = (w: Workforce) => w.people.size;
/** Posts open and waiting for someone: the crews' are the ones players can sign on to. */
export const openPosts = (w: Workforce, day: number) => w.pending.filter((p) => p.day <= day);
export const onDuty = (w: Workforce, id: string) => w.people.has(id) && !w.away.has(id);
