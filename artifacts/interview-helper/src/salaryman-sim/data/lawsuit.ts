/**
 * Lawyers, not only guns (user, Dec 22: "some come with lawyers, some come with guns"; "we need a law office and a virtual
 * court system"; LAWYERUP is the law office, SHADOW COURT the court; "lawyer or guns is part of the whole rival
 * competition system"; "the witness system is important to the courts"). Part of OFFICE POLITICS: the same rivals that
 * firebomb a suite (data/raids.ts) may sue instead, and a firebomb that lands gives you standing to sue back.
 *
 * A case stands on its witnesses. Counsel from LAWYERUP, your BRAINS and the suits' opinion of you move the odds, which are
 * always shown. Either side can settle. Leaning on a witness can win a case or sink it. The verdict is fixed by the case
 * itself, so reloading never rolls it again.
 */
import { RAID_BY, type RaidBy } from "./raids";
import { ROSTER } from "./roster";

export const COURT_KEY = "salaryman.sim.court";
export const HEARING_MS = 3 * 3_600_000;
/** How long after a firebomb you can still file over it. */
export const CLAIM_MS = 3 * 86_400_000;
export const FILING_FEE = 300;
export const WITNESS_PRICE = 800;
export const GUARD_PRICE = 700;
/** What a lawyer gains from the full three hours to prepare; a hearing rushed forward gives that up. */
export const PREP_EDGE = 0.1;
export const COUNSEL = [
  { id: 0, name: "NOBODY", fee: 0, edge: 0, note: "YOU SPEAK FOR YOURSELF" },
  { id: 1, name: "ASSOCIATE", fee: 1200, edge: 0.15, note: "KNOWS THE FORMS" },
  { id: 2, name: "SENIOR PARTNER", fee: 5000, edge: 0.3, note: "KNOWS THE JUDGE" },
] as const;

export type Witness = { id: string; name: string; state: "standing" | "bought" | "dead" | "scared"; /** a MUSCLE guard stays with them until the hearing */ guarded?: boolean };
/** The one thing you may say: nothing new, an attack on their story, or asking for less. */
export type Statement = "facts" | "challenge" | "modest";
export type Case = {
  id: string; side: "defendant" | "plaintiff"; by: RaidBy; claim: string; damages: number;
  filedAt: number; hearingAt: number; witnesses: Witness[]; counsel: 0 | 1 | 2; feePaid: number;
  /** what you said when the judge asked (data/hearing.ts) */
  said?: Statement;
  /** your idea was registered before they copied it (data/ip.ts) */
  proof?: boolean;
  /** you were caught leaning on a witness */
  tampered?: boolean;
  outcome?: "won" | "lost" | "settled"; endedAt?: number;
};
/** A wrong done to you that you can still take to court. */
export type Claim = { by: RaidBy; damages: number; at: number; what?: "ARSON" | "STOLEN CLIENT LIST" | "BURGLARY" | "FRAUD" | "HEIST" | "STOLEN IP"; proof?: boolean };
export type Court = { open: Case | null; past: Case[]; claim: Claim | null };

const CLAIMS: Record<RaidBy, readonly string[]> = {
  family: ["BREACH OF A HANDSHAKE", "MONEY OWED TO FRIENDS"],
  gang: ["DAMAGE TO A STOREFRONT"],
  rival: ["UNFAIR COMPETITION", "POACHING CUSTOMERS", "COPYING A PRODUCT", "BREACH OF CONTRACT"],
  street: ["INJURY AND DISTRESS", "STOLEN PROPERTY"],
  suits: ["OPERATING WITHOUT CLEARANCE", "CONDUCT AGAINST PABLO CORP", "UNPAID BUILDING LEVIES"],
};
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

/** Whether this enemy sends a lawyer rather than a fire this time. The suits only ever send lawyers. */
export function sendsLawyer(by: RaidBy, key: string, hour: number): boolean {
  const p = { suits: 1, rival: 0.8, street: 0.25, family: 0.1, gang: 0 }[by];
  return hash(`law:${key}:${hour}`) < p;
}
/** What they ask for: a bite of what you are worth, never pocket change and never your whole life. */
export const damagesFor = (netWorth: number): number => Math.round(clamp(netWorth * 0.02, 1500, 25_000) / 100) * 100;

function witnessesFor(id: string, n: number, dead: ReadonlySet<string>): Witness[] {
  const living = ROSTER.filter((r) => !dead.has(r.id));
  const out: Witness[] = [];
  for (let i = 0; out.length < n && i < n * 6; i++) {
    const r = living[Math.floor(hash(`${id}:w${i}`) * living.length)];
    if (r && !out.some((w) => w.id === r.id)) out.push({ id: r.id, name: r.name, state: "standing" });
  }
  return out;
}
export function newCase(side: Case["side"], by: RaidBy, damages: number, key: string, now: number, dead: ReadonlySet<string> = new Set(), what: Claim["what"] = "ARSON"): Case {
  const id = `case-${key}-${Math.floor(now / 1000).toString(36)}`;
  const list = CLAIMS[by];
  const claim = side === "plaintiff" ? what : list[Math.floor(hash(`${id}:c`) * list.length)];
  const n = 1 + Math.floor(hash(`${id}:n`) * (side === "plaintiff" ? 2 : 3));
  return { id, side, by, claim, damages, filedAt: now, hearingAt: now + HEARING_MS, witnesses: witnessesFor(id, n, dead), counsel: 0, feePaid: 0 };
}

export type Bench = { brains: number; suits: number; dead?: ReadonlySet<string>; now?: number };
const testifies = (w: Witness, dead?: ReadonlySet<string>) => w.state === "standing" && !dead?.has(w.id);
/** How often picking their story apart works. */
export const statementOdds = (brains: number): number => clamp(0.4 + brains * 0.04, 0.05, 0.8);
function saidEdge(c: Case, brains: number): number {
  if (c.said === "challenge") return hash(`${c.id}:challenge`) < statementOdds(brains) ? 0.12 : -0.12;
  if (c.said === "modest") return c.side === "defendant" ? -0.08 : 0.1;
  return 0;
}
/** What changes hands if the claim holds: asking for less costs a losing defendant half, and wins a plaintiff 60%. */
export const damagesDue = (c: Case): number => (c.said === "modest" ? Math.round(c.damages * (c.side === "defendant" ? 0.5 : 0.6)) : c.damages);
/** Your chance at the bench, 0-1. Witnesses speak for whoever brought the case. */
export function winOdds(c: Case, b: Bench): number {
  const speak = c.witnesses.filter((w) => testifies(w, b.dead)).length;
  const base = c.side === "defendant" ? 0.75 - 0.15 * speak : 0.2 + 0.15 * speak;
  const prep = c.counsel && b.now ? PREP_EDGE * clamp((b.now - c.filedAt) / HEARING_MS, 0, 1) : 0;
  return clamp(base + prep + COUNSEL[c.counsel].edge + Math.min(0.12, b.brains * 0.015) + clamp(b.suits, -100, 100) * 0.0008 - (c.tampered ? 0.2 : 0) + (c.proof ? 0.15 : 0) + saidEdge(c, b.brains), 0.05, 0.95);
}
export const verdict = (c: Case, b: Bench): "won" | "lost" => (hash(`${c.id}:verdict`) < winOdds(c, b) ? "won" : "lost");
/** Settling: they take 60% to go away; from the other side you are offered half. */
export const settlement = (c: Case): number => Math.round(c.damages * (c.side === "defendant" ? 0.6 : 0.5));
/** Leaning on a witness against you: seven in ten take the money, the rest tell the judge. */
export function leanOn(c: Case, witnessId: string): Case {
  const caught = hash(`${c.id}:${witnessId}:lean`) >= 0.7;
  return caught ? { ...c, tampered: true } : { ...c, witnesses: c.witnesses.map((w) => (w.id === witnessId ? { ...w, state: "bought" as const } : w)) };
}
/** When you sue, they get to your witnesses: about half of the ones nobody guards are frightened off at some point before the
 *  hearing, at a moment set by the case (user, Dec 22: "witnesses can be killed"; a witness can be "protected"). */
export function scareWitnesses(c: Case, now: number, dead?: ReadonlySet<string>): { c: Case; scared: Witness[] } {
  if (c.side !== "plaintiff" || c.outcome) return { c, scared: [] };
  const hit = c.witnesses.filter((w) => testifies(w, dead) && !w.guarded && hash(`${c.id}:${w.id}:scare`) < 0.5 && now >= c.filedAt + HEARING_MS * (0.2 + 0.7 * hash(`${c.id}:${w.id}:when`)));
  return hit.length ? { c: { ...c, witnesses: c.witnesses.map((w) => (hit.includes(w) ? { ...w, state: "scared" as const } : w)) }, scared: hit } : { c, scared: [] };
}
export const guardWitness = (c: Case, id: string): Case => ({ ...c, witnesses: c.witnesses.map((w) => (w.id === id ? { ...w, guarded: true } : w)) });
export const caseLine = (c: Case): string => (c.side === "defendant" ? `${RAID_BY[c.by]} v. YOU` : `YOU v. ${RAID_BY[c.by]}`);

export function close(court: Court, outcome: NonNullable<Case["outcome"]>, now: number): Court {
  return court.open ? { ...court, open: null, past: [{ ...court.open, outcome, endedAt: now }, ...court.past].slice(0, 8) } : court;
}
export function loadCourt(): Court {
  try {
    const o = JSON.parse(localStorage.getItem(COURT_KEY) ?? "null") as Partial<Court> | null;
    const ok = (c: unknown): c is Case => !!c && typeof (c as Case).id === "string" && Array.isArray((c as Case).witnesses) && (c as Case).by in RAID_BY && Number.isFinite((c as Case).damages) && !!COUNSEL[(c as Case).counsel];
    return { open: ok(o?.open) ? o!.open! : null, past: (Array.isArray(o?.past) ? o!.past! : []).filter(ok), claim: o?.claim && o.claim.by in RAID_BY && Number.isFinite(o.claim.damages) ? o.claim : null };
  } catch { return { open: null, past: [], claim: null }; }
}
export function saveCourt(c: Court): void { try { localStorage.setItem(COURT_KEY, JSON.stringify(c)); } catch { /* private mode */ } }
