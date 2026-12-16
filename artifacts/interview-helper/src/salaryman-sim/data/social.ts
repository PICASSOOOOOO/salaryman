/**
 * Who knows what. Nobody knows what another person does unless they are related, friends, used to work
 * with them, work in the same unit or chain of command, or heard it as gossip. Some people are enemies,
 * and units in the same trade are always in corporate competition (RDR2 Nemesis-style bad blood, but
 * also alliances). Everything is generated from the roster, so it is stable and testable.
 */
import { ROSTER, type RosterNpc } from "./roster";

export type Tie = "family" | "friend" | "enemy" | "former-colleague" | "rival";
export type Edge = { a: string; b: string; tie: Tie };

function unit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Units in the same trade compete. Matched by the unit's name after the floor prefix. */
const TRADES: string[][] = [
  ["common-table-67", "cafe", "restaurant", "tea"],
  ["phone"],
  ["antique"],
  ["salon", "barber"],
  ["music", "record", "radio", "music-studio"],
  ["furniture", "mattress", "lighting", "mirror"],
  ["banco-ombra", "jewelry-watches-gold-exchange"],
  ["formal-clothing", "shoes"],
  ["collections", "corporate-security"],
  ["power", "power-station", "water", "water-pumping", "plumbing-department"],
];
const slugOf = (unitId: string) => unitId.replace(/^[0-9B]+[0-9]?-/, "");
export const tradeOf = (unitId: string): number => TRADES.findIndex((t) => t.includes(slugOf(unitId)));
/** Two different units that compete with each other. */
export const rivalUnits = (a: string, b: string): boolean => a !== b && tradeOf(a) >= 0 && tradeOf(a) === tradeOf(b);

const key = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const has = (n: RosterNpc, trait: string) => n.personality.traits.includes(trait);

export function buildTies(roster: readonly RosterNpc[] = ROSTER): Edge[] {
  const edges = new Map<string, Edge>();
  const add = (a: string, b: string, tie: Tie) => {
    if (a === b || edges.has(key(a, b))) return;
    edges.set(key(a, b), { a, b, tie });
  };
  const bosses = roster.filter((n) => n.rank !== "staff");
  for (const n of roster) {
    // friends: mostly at work (same unit or floor), sometimes across the tower
    const mates = roster.filter((m) => m.id !== n.id && m.unitId === n.unitId);
    const nearFloor = roster.filter((m) => m.id !== n.id && m.unitId !== n.unitId && m.unitName.length && m.unitId.slice(0, 2) === n.unitId.slice(0, 2));
    const friends = has(n, "kind") || has(n, "loyal") || has(n, "generous") ? 3 : has(n, "shy") ? 1 : 2;
    for (let i = 0; i < friends; i++) {
      const pool = unit(`${n.id}:fp${i}`) < 0.6 && mates.length ? mates : unit(`${n.id}:fq${i}`) < 0.6 && nearFloor.length ? nearFloor : roster;
      add(n.id, pool[Math.floor(unit(`${n.id}:f${i}`) * pool.length)].id, "friend");
    }
    // enemies: a grudge with someone, more often with a rival unit's people
    const grudgy = has(n, "suspicious") || has(n, "competitive") || has(n, "blunt") || has(n, "stubborn");
    if (unit(`${n.id}:enemy`) < (grudgy ? 0.5 : 0.18)) {
      const rivals = roster.filter((m) => rivalUnits(n.unitId, m.unitId));
      const pool = rivals.length && unit(`${n.id}:er`) < 0.7 ? rivals : roster;
      add(n.id, pool[Math.floor(unit(`${n.id}:e`) * pool.length)].id, "enemy");
    }
    // family: a handful are related to someone elsewhere in the tower
    if (unit(`${n.id}:fam`) < 0.12) {
      const pool = roster.filter((m) => m.unitId !== n.unitId);
      add(n.id, pool[Math.floor(unit(`${n.id}:fm`) * pool.length)].id, "family");
    }
    // used to work somewhere else: knows people there
    if (unit(`${n.id}:former`) < 0.3) {
      const pool = roster.filter((m) => m.unitId !== n.unitId);
      const old = pool[Math.floor(unit(`${n.id}:fo`) * pool.length)];
      for (const m of roster.filter((x) => x.unitId === old.unitId && x.rank !== "staff")) add(n.id, m.id, "former-colleague");
    }
  }
  // corporate competition: the bosses of rival units are rivals
  for (const a of bosses) for (const b of bosses) if (a.id < b.id && rivalUnits(a.unitId, b.unitId) && (a.rank === "owner" || a.rank === "manager") && a.rank === b.rank) add(a.id, b.id, "rival");
  return [...edges.values()];
}

export const TIES: readonly Edge[] = buildTies();
const byNpc = new Map<string, Edge[]>();
for (const e of TIES) for (const id of [e.a, e.b]) byNpc.set(id, [...(byNpc.get(id) ?? []), e]);
export const tiesOf = (id: string): Edge[] => byNpc.get(id) ?? [];
export const tieBetween = (a: string, b: string): Tie | null => tiesOf(a).find((e) => (e.a === b || e.b === b))?.tie ?? null;

const same = (roster: readonly RosterNpc[], a: string, b: string) => {
  const x = roster.find((n) => n.id === a), y = roster.find((n) => n.id === b);
  return !!x && !!y && x.unitId === y.unitId;
};

/** Do they know what the other does for a living, without gossip? */
export function knowsJob(a: string, b: string, roster: readonly RosterNpc[] = ROSTER): boolean {
  if (a === b || same(roster, a, b)) return true;
  const t = tieBetween(a, b);
  return t === "family" || t === "friend" || t === "former-colleague";
}

// ---------- gossip ----------
export type Fact = { id: string; about: string; text: string; kind: "job" | "secret" | "news" | "scandal"; negative: boolean };
export type Heard = { fact: Fact; accuracy: number; hops: number };
/** What each person has heard so far. */
export type Minds = Map<string, Map<string, Heard>>;

export function newMinds(): Minds { return new Map(); }
export function tell(minds: Minds, who: string, fact: Fact, accuracy = 1, hops = 0): void {
  const m = minds.get(who) ?? new Map<string, Heard>();
  const old = m.get(fact.id);
  if (!old || old.accuracy < accuracy) m.set(fact.id, { fact, accuracy, hops });
  minds.set(who, m);
}
export const knows = (minds: Minds, who: string, factId: string) => minds.get(who)?.has(factId) ?? false;

/** Who someone will pass a story on to: family, friends, former colleagues and their own unit. Enemies hear it only if it is bad news about themselves or their side. */
export function listeners(id: string, fact: Fact, roster: readonly RosterNpc[] = ROSTER): string[] {
  const me = roster.find((n) => n.id === id);
  const out = new Set<string>();
  for (const e of tiesOf(id)) {
    const other = e.a === id ? e.b : e.a;
    if (e.tie === "family" || e.tie === "friend" || e.tie === "former-colleague") out.add(other);
    // gloating: enemies and rivals love to hear bad things about the other side
    if ((e.tie === "enemy" || e.tie === "rival") && fact.negative) out.add(other);
  }
  if (me) for (const m of roster) if (m.unitId === me.unitId && m.id !== id && unit(`${id}:${m.id}:${fact.id}:desk`) < 0.5) out.add(m.id);
  return [...out];
}

/** One round of talk: everyone who knows a story may pass it on. Gossipy people always do; others sometimes. Each retelling gets a little less accurate. */
export function gossipRound(minds: Minds, round: number, roster: readonly RosterNpc[] = ROSTER): number {
  const carriers: [string, Heard][] = [];
  for (const [who, m] of minds) for (const h of m.values()) carriers.push([who, h]);
  let spread = 0;
  for (const [who, h] of carriers) {
    const npc = roster.find((n) => n.id === who);
    const chance = npc && has(npc, "gossipy") ? 1 : npc && (has(npc, "shy") || has(npc, "loyal")) ? 0.25 : 0.55;
    for (const to of listeners(who, h.fact, roster)) {
      if (knows(minds, to, h.fact.id)) continue;
      if (unit(`${who}:${to}:${h.fact.id}:${round}`) >= chance) continue;
      tell(minds, to, h.fact, Math.max(0.1, h.accuracy * 0.85), h.hops + 1);
      spread++;
    }
  }
  return spread;
}

/** What one person can say about another: the job if they would know it, otherwise only what they heard. */
export function whatTheySayAbout(minds: Minds, speaker: string, subject: string, roster: readonly RosterNpc[] = ROSTER): string[] {
  const lines: string[] = [];
  const s = roster.find((n) => n.id === subject);
  if (s && knowsJob(speaker, subject, roster)) lines.push(`${s.name} is the ${s.title.toLowerCase()} at ${s.unitName}.`);
  for (const h of minds.get(speaker)?.values() ?? []) if (h.fact.about === subject) lines.push(h.accuracy > 0.6 ? h.fact.text : `Something about ${s?.name ?? "them"}, but they are not sure what.`);
  return lines;
}

/** A few stories already going round the tower when the server starts. Deterministic from the roster. */
export function seedMinds(roster: readonly RosterNpc[] = ROSTER): Minds {
  const minds = newMinds();
  const stories: [string, Fact["kind"], boolean][] = [
    ["was seen counting cash after hours", "scandal", true],
    ["got a raise from the Building Director", "news", false],
    ["has been sleeping in the stockroom", "secret", true],
    ["is quietly looking for a new post", "secret", false],
    ["argued with the manager over the shift roster", "news", true],
  ];
  stories.forEach(([text, kind, negative], i) => {
    const about = roster[Math.floor(unit(`seed:${i}:about`) * roster.length)];
    const from = roster[Math.floor(unit(`seed:${i}:from`) * roster.length)];
    tell(minds, from.id, { id: `seed-${i}`, about: about.id, text: `${about.name} ${text}`, kind, negative });
  });
  return minds;
}
/** One thing this person has heard, said the way they would say it (unsure when it has been passed around a lot). */
export function somethingHeard(minds: Minds, who: string): string | null {
  const heard = [...(minds.get(who)?.values() ?? [])].sort((a, b) => b.accuracy - a.accuracy)[0];
  if (!heard) return null;
  return heard.accuracy > 0.6 ? heard.fact.text : `I heard something about ${heard.fact.text.split(" ").slice(0, 2).join(" ")}, but you know how people talk.`;
}
