// NPCs against NPCs (user, Dec 19: the NO LAW clip, "we need this system", "it's mostly for npcs against npcs";
// deaths and closed shops are the same for everyone in the city, and shops reopen under new owners after a while).
// Enemies in the tower clash on their own: words, a robbery, a beating, a wrecked shop, now and then a killing. Every
// wrong leaves grudges with the victim and their family and friends, and grudges bring revenge, so feuds escalate.
// It all runs from the real clock and the roster's own ties, so every player sees the same tower history with no
// server. Shops are looked after (user: "shops and owners have multiple shifts and workers and families and people
// who can look out for the shops"): the more crew and family a victim has around them, the less a wrecking or a
// killing gets through, and a shop whose boss is killed shuts only for a day of mourning, then the next in line (the
// shift lead, another of the crew, or family) runs it.
import { ROSTER, type RosterNpc } from "./roster";
import { TIES, tiesOf } from "./social";
import { violenceOf } from "./violence";

export type FeudKind = "words" | "robbed" | "beat" | "wrecked" | "killed";
export type Incident = { day: number; hour: number; by: string; victim: string; kind: FeudKind; story: string; grudge: boolean };
export type FeudState = { dead: Map<string, number>; grudges: Map<string, Map<string, number>>; closed: Map<string, { until: number; why: string; newOwner: boolean; successor?: string }>; log: Incident[] };

/** The first day feuds run (Dec 19, 2026). */
export const FEUD_START = 352;
export const GRUDGE_DAYS = 14;
const ENEMY_ODDS = 0.012, GRUDGE_ODDS = 0.04;

const hash = (s: string): number => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return ((h >>> 0) % 100000) / 100000; };
const byId = new Map(ROSTER.map((n) => [n.id, n]));
const first = (n?: RosterNpc) => (n?.name ?? "someone").split(" ")[0];
const isBoss = (n: RosterNpc) => n.rank === "owner" || n.rank === "manager";

function story(kind: FeudKind, a: RosterNpc, v: RosterNpc, revenge: boolean): string {
  const why = revenge ? " Payback, people say." : "";
  switch (kind) {
    case "words": return `${a.name} and ${v.name} had it out by the lounges. Shouting, nothing more.${why}`;
    case "robbed": return `${a.name} went through ${first(v)}'s locker and walked off with the week's pay.${why}`;
    case "beat": return `${a.name} put ${v.name} in Lumen Care.${why}`;
    case "wrecked": return `${a.name} smashed up ${v.unitName} before the crew could stop it. Shut for the day.${why}`;
    case "killed": return `${v.name} of ${v.unitName} is dead. Everyone says it was ${a.name}.${why}`;
  }
}

/** People who look out for someone: their unit's crew and their family and friends. */
export function lookouts(v: RosterNpc, dead: ReadonlyMap<string, number> = new Map()): number {
  const crew = ROSTER.filter((n) => n.unitId === v.unitId && n.id !== v.id && !dead.has(n.id)).length;
  const close = tiesOf(v.id).filter((t) => (t.tie === "family" || t.tie === "friend") && !dead.has(t.a === v.id ? t.b : t.a)).length;
  return crew + close;
}

function pickKind(a: RosterNpc, v: RosterNpc, revenge: boolean, r: number, guard: number): FeudKind {
  const heat = violenceOf({ personality: a.personality }) + (revenge ? 0.2 : 0);
  // crew and family nearby stop the worst of it
  const cover = 1 / (1 + 0.35 * guard);
  const kill = (0.015 + heat * 0.06) * cover, beat = (0.18 + heat * 0.3) * (0.5 + 0.5 * cover), wreck = isBoss(v) ? 0.06 * cover : 0, rob = 0.2;
  if (r < kill) return "killed";
  if (r < kill + wreck) return "wrecked";
  if (r < kill + wreck + beat) return "beat";
  if (r < kill + wreck + beat + rob) return "robbed";
  return "words";
}

const holdGrudge = (s: FeudState, holder: string, target: string, day: number) => {
  if (holder === target || s.dead.has(holder)) return;
  const m = s.grudges.get(holder) ?? new Map<string, number>();
  m.set(target, day);
  s.grudges.set(holder, m);
};

/** One day of the tower's own feuds. */
export function stepFeuds(s: FeudState, day: number, uptoHour = 24): Incident[] {
  const out: Incident[] = [];
  const pairs: Array<[string, string, boolean]> = [];
  for (const e of TIES) if (e.tie === "enemy") { pairs.push([e.a, e.b, false]); pairs.push([e.b, e.a, false]); }
  for (const [holder, targets] of s.grudges) for (const [t, since] of targets) if (day - since <= GRUDGE_DAYS) pairs.push([holder, t, true]);
  const busy = new Set<string>();
  for (const [a, v, revenge] of pairs) {
    if (busy.has(a) || busy.has(v) || s.dead.has(a) || s.dead.has(v)) continue;
    const roll = hash(`${a}>${v}:${day}:${revenge ? "g" : "e"}`);
    if (roll >= (revenge ? GRUDGE_ODDS : ENEMY_ODDS) / 2) continue;
    const hour = 8 + Math.floor(hash(`${a}>${v}:${day}:h`) * 14);
    if (hour >= uptoHour) continue;
    const an = byId.get(a), vn = byId.get(v);
    if (!an || !vn) continue;
    const kind = pickKind(an, vn, revenge, hash(`${a}>${v}:${day}:k`), lookouts(vn, s.dead));
    busy.add(a); busy.add(v);
    const inc: Incident = { day, hour, by: a, victim: v, kind, story: story(kind, an, vn, revenge), grudge: kind !== "words" };
    out.push(inc);
    if (kind !== "words") {
      holdGrudge(s, v, a, day);
      for (const t of tiesOf(v)) if (t.tie === "family" || t.tie === "friend") holdGrudge(s, t.a === v ? t.b : t.a, a, day);
    }
    // settling a score ends that grudge
    s.grudges.get(a)?.delete(v);
    if (kind === "killed") {
      s.dead.set(v, day);
      s.grudges.delete(v);
      if (isBoss(vn)) {
        const RANK = { owner: 0, manager: 1, "shift-lead": 2, staff: 3 } as Record<string, number>;
        const next = ROSTER.filter((n) => n.unitId === vn.unitId && n.id !== vn.id && !s.dead.has(n.id)).sort((x, y) => (RANK[x.rank] ?? 9) - (RANK[y.rank] ?? 9))[0]
          ?? tiesOf(vn.id).filter((t) => t.tie === "family").map((t) => byId.get(t.a === vn.id ? t.b : t.a)).find((n) => n && !s.dead.has(n.id));
        s.closed.set(vn.unitId, { until: day + 1, why: `${first(vn)} is dead. Closed today out of respect.`, newOwner: true, successor: next?.name });
      }
    } else if (kind === "wrecked") s.closed.set(vn.unitId, { until: day + 1, why: `Smashed up by ${an.name}. Closed today.`, newOwner: false });
  }
  s.log.push(...out);
  if (s.log.length > 200) s.log.splice(0, s.log.length - 200);
  return out;
}

let cache: { key: string; s: FeudState } | null = null;
/** The tower's feud history from the first day up to now (the same for every player). */
export function feudsNow(now = new Date(), dayOf: (t: number) => number): FeudState {
  const today = dayOf(now.getTime()), hour = now.getHours();
  const key = `${today}:${hour}`;
  if (cache?.key === key) return cache.s;
  const s: FeudState = { dead: new Map(), grudges: new Map(), closed: new Map(), log: [] };
  for (let d = FEUD_START; d <= today; d++) stepFeuds(s, d, d === today ? hour + 1 : 24);
  cache = { key, s };
  return s;
}

/** A shop shut today: why, and whether it reopens under a new owner. */
export function closure(s: FeudState, unitId: string, today: number) {
  const c = s.closed.get(unitId);
  return c && today < c.until ? c : null;
}
/** Reopened after its boss was killed. */
export const underNewManagement = (s: FeudState, unitId: string, today: number) => {
  const c = s.closed.get(unitId);
  return !!c && c.newOwner && today >= c.until && today < c.until + 7;
};
/** Something the tower is talking about: the latest incident in the last three days. */
export function latestTalk(s: FeudState, today: number): string | null {
  const recent = s.log.filter((i) => today - i.day <= 3 && i.kind !== "words");
  return recent.length ? recent[recent.length - 1].story : null;
}

/** The tower's news: incidents of the last few days (no plain arguments), newest first. */
export function towerNews(s: FeudState, today: number, days = 3, max = 8): Incident[] {
  return s.log.filter((i) => today - i.day <= days && i.kind !== "words").slice(-max).reverse();
}
