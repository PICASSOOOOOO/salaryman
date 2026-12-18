// Consequences (user, Dec 19: the NO LAW clip, "we need this system": your decisions have real consequences, NPCs
// remember what you've done, your actions permanently change how they interact with you, kill a shopkeeper and that
// shop closes). Every notable thing the player does is a deed. The victim knows at once; their family, friends and
// coworkers hear within the hour; the rest of the tower hears it as gossip over a day (a witnessed deed) or a few days
// (one nobody saw but the victim). When someone first hears, it moves how they feel about you and they say so.
// The dead stay dead: they never walk the tower again.
import { tieBetween } from "./social";
import { ROSTER } from "./roster";

export type DeedKind = "killed" | "theft" | "assault" | "helped" | "crew";
export type Deed = { id: string; kind: DeedKind; victim?: string; victimName?: string; at: number; seen: boolean };

const KEY = "salaryman.sim.deeds";
const DEAD_KEY = "salaryman.sim.dead";
const CAP = 80;

function read<T>(k: string, fallback: T): T { try { const v = JSON.parse(localStorage.getItem(k) ?? "null"); return v ?? fallback; } catch { return fallback; } }
function write(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full or private */ } }

export const loadDeeds = (): Deed[] => { const d = read<Deed[]>(KEY, []); return Array.isArray(d) ? d : []; };
/** Record a deed (an id already on file is ignored, so "once a day" deeds can use a dated id). */
export function addDeed(d: Deed): Deed[] {
  const all = loadDeeds();
  if (all.some((x) => x.id === d.id)) return all;
  const next = [...all, d].slice(-CAP);
  write(KEY, next);
  return next;
}

/** Roster people who are dead. Shared with tower life so they never walk again. */
export const DEAD: Set<string> = new Set(read<string[]>(DEAD_KEY, []));
export function markDead(rosterId: string) { DEAD.add(rosterId); write(DEAD_KEY, [...DEAD]); }

const hash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };

/** Close to the victim: family, friends, coworkers in the same unit. */
function closeTo(npc: string, victim: string): boolean {
  if (npc === victim) return true;
  if (tieBetween(npc, victim)) return true;
  const a = ROSTER.find((n) => n.id === npc), b = ROSTER.find((n) => n.id === victim);
  return !!a && !!b && a.unitId === b.unitId;
}

/** Share of the tower that has heard a deed by now. */
export function spread(d: Deed, now = Date.now()): number {
  const hours = Math.max(0, (now - d.at) / 3_600_000);
  return d.seen ? Math.min(1, hours / 24) : Math.min(0.6, hours / 72);
}

/** Does this person know about this deed yet? */
export function knows(npc: string, d: Deed, now = Date.now()): boolean {
  if (d.victim && closeTo(npc, d.victim)) return d.victim === npc || now - d.at >= (d.seen ? 0 : 3_600_000);
  if (d.kind === "crew" || d.kind === "helped") return hash(`${npc}:${d.id}`) < Math.min(0.5, spread(d, now));
  return hash(`${npc}:${d.id}`) < spread(d, now);
}

const BASE: Record<DeedKind, number> = { killed: -30, theft: -10, assault: -8, helped: 5, crew: 3 };
/** How hearing of a deed moves this person's feelings about you (twice as hard if they were close to the victim). */
export function deedDisp(npc: string, d: Deed): number {
  const b = BASE[d.kind];
  if (d.victim && closeTo(npc, d.victim) && b < 0) return d.victim === npc ? b * 2 : Math.round(b * 1.8);
  return b;
}

const first = (n?: string) => (n ?? "someone").split(" ")[0];
/** What they say when they first bring it up. */
export function deedLine(npc: string, d: Deed): string {
  const close = !!d.victim && closeTo(npc, d.victim);
  switch (d.kind) {
    case "killed": return close ? `You killed ${first(d.victimName)}. I won't forget that.` : `You're the one who killed ${first(d.victimName)}. Everybody knows.`;
    case "theft": return d.victim === npc ? "You. You went through my pockets." : close ? `You robbed ${first(d.victimName)}. ${first(d.victimName)} told me.` : "Heard you've got quick hands. Keep them where I can see them.";
    case "assault": return d.victim === npc ? "Last time we met you put me on the floor." : close ? `You put ${first(d.victimName)} on the floor. We talk, you know.` : "Heard you've been fighting in the tower.";
    case "helped": return "Heard you've been helping people out. That counts for something.";
    case "crew": return "You're the one fixing the place up. Thanks for that.";
  }
}

/** Deeds this person knows about that they have not yet reacted to (by `deed:` flags on their rapport). */
export function newlyHeard(npc: string, deeds: readonly Deed[], flags: readonly string[], now = Date.now()): Deed[] {
  return deeds.filter((d) => !flags.includes(`deed:${d.id}`) && knows(npc, d, now));
}

/** What the tower says about you: your bad deeds of the last three days once word is out (seen, or a day old), newest first. */
export function deedNews(deeds: readonly Deed[], now = Date.now(), max = 4): { at: number; kind: DeedKind; story: string }[] {
  const DAY = 86_400_000;
  const verb: Partial<Record<DeedKind, string>> = { killed: "killed", theft: "robbed", assault: "beat up" };
  return deeds
    .filter((d) => verb[d.kind] && now - d.at <= 3 * DAY && (d.seen || now - d.at >= DAY))
    .sort((a, b) => b.at - a.at)
    .slice(0, max)
    .map((d) => ({ at: d.at, kind: d.kind, story: `People are saying you ${verb[d.kind]} ${d.victimName ?? "someone"}.` }));
}
