import { parseEmployment, type Employment } from "./employment";
import { MAX_STAMINA_QUARTERS } from "./economy";
import type { Plan } from "./debt";
import { parseLease, type Lease } from "./lease";
import { parsePieces, type Piece } from "./build";
import { parseActiveJob, type ActiveJob } from "./jobs";
import { parseOrigin, type Origin } from "./origins";

/** What the game keeps between visits. Autosaved, and saved again when you sleep in a bed. */
export type SaveGame = {
  v: 1;
  character: "boy" | "girl";
  /** Body and faction chosen at the start. */
  origin?: Origin | null;
  employment?: Employment | null;
  lease?: Lease | null;
  /** Walls, doors and furniture the player built in their suite. */
  built?: Piece[];
  /** The job the player has taken, if any. */
  job?: ActiveJob | null;
  /** Where the player last slept: they wake here on return. */
  bed?: { floorId: string; x: number; y: number } | null;
  /** Real time when the clinic lets the player go after passing out. */
  lockUntil?: number | null;
  /** The one-time staff grant has been paid into this save. */
  granted?: boolean;
  /** How much staff grant cash this save has received so far (a raised grant tops up the difference). */
  grantFiat?: number;
  /** Gold held, in troy ounces. */
  gold?: number;
  /** SUITCASE contents and the two POCKETS slots. */
  bag?: string[];
  pockets?: { primary: string | null; secondary: string | null };
  /** The body: parts, organs, blood, poison, thirst and hunger. */
  body?: unknown;
  /** Experience points, artificial (blue) hearts, and whether the free one has been offered. */
  xp?: number;
  artificial?: number;
  freeHeart?: boolean;
  /** How many times this player has been killed (each death drops one more percent of carried cash). */
  deaths?: number;
  /** The four hidden quick slots a briefcase adds (keys 3-6). */
  extra?: (string | null)[];
  credit?: number;
  cash: number;
  bank: number;
  debt: number;
  plan: Plan | null;
  stamina: number;
  voucher: number | null;
  savedAt: number;
};

export const SAVE_KEY = "salaryman.sim.save";
const num = (x: unknown, min: number, max: number, fallback: number) => (typeof x === "number" && Number.isFinite(x) ? Math.min(max, Math.max(min, x)) : fallback);

function parsePlan(x: unknown): Plan | null {
  if (!x || typeof x !== "object") return null;
  const p = x as Record<string, unknown>;
  const balance = num(p.balance, 0, 1e12, 0);
  if (balance <= 0) return null;
  return {
    balance,
    principal: num(p.principal, 0, 1e12, balance),
    aprBps: num(p.aprBps, 0, 10_000, 1800),
    installment: num(p.installment, 1, 1e12, balance),
    term: num(p.term, 1, 120, 12),
    paid: num(p.paid, 0, 1e12, 0),
    missed: num(p.missed, 0, 3, 0),
    nextDueAt: num(p.nextDueAt, 0, 1e15, Date.now()),
  };
}

function parseBed(x: unknown): { floorId: string; x: number; y: number } | null {
  if (!x || typeof x !== "object") return null;
  const b = x as Record<string, unknown>;
  if (typeof b.floorId !== "string" || !/^[0-9]{2}$|^B[0-9]$/.test(b.floorId)) return null;
  return { floorId: b.floorId, x: num(b.x, 0, 2000, 0), y: num(b.y, 0, 2000, 0) };
}

/** Reads a save defensively: anything missing or wrong falls back to a safe value; garbage returns null. */
export function parseSave(raw: string | null | undefined): SaveGame | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw) as Record<string, unknown>;
    if (d.v !== 1 || (d.character !== "boy" && d.character !== "girl")) return null;
    return {
      v: 1,
      character: d.character,
      origin: parseOrigin(d.origin),
      employment: parseEmployment(d.employment),
      lease: parseLease(d.lease),
      built: parsePieces(d.built),
      job: parseActiveJob(d.job),
      bed: parseBed(d.bed),
      lockUntil: typeof d.lockUntil === "number" && d.lockUntil > Date.now() && d.lockUntil < Date.now() + 3600e3 ? d.lockUntil : null,
      granted: d.granted === true,
      grantFiat: num(d.grantFiat, 0, 1e9, d.granted === true ? 1000 : 0),
      gold: num(d.gold, 0, 1e9, 0),
      extra: Array.isArray(d.extra) ? [0, 1, 2, 3].map((i) => (typeof (d.extra as unknown[])[i] === "string" ? (d.extra as string[])[i] : null)) : undefined,
      body: d.body && typeof d.body === "object" ? d.body : undefined,
      xp: typeof d.xp === "number" && d.xp >= 0 ? Math.floor(d.xp) : 0,
      artificial: typeof d.artificial === "number" && d.artificial >= 0 ? Math.floor(d.artificial) : 0,
      freeHeart: d.freeHeart === true,
      deaths: typeof d.deaths === "number" && d.deaths >= 0 ? Math.floor(d.deaths) : 0,
      bag: Array.isArray(d.bag) ? (d.bag as unknown[]).filter((x): x is string => typeof x === "string").slice(0, 60) : [],
      pockets: d.pockets && typeof d.pockets === "object" ? { primary: typeof (d.pockets as { primary?: unknown }).primary === "string" ? (d.pockets as { primary: string }).primary : null, secondary: typeof (d.pockets as { secondary?: unknown }).secondary === "string" ? (d.pockets as { secondary: string }).secondary : null } : undefined,
      credit: num(d.credit, 300, 850, 680),
      cash: num(d.cash, 0, 1e12, 0),
      bank: num(d.bank, 0, 1e12, 0),
      debt: num(d.debt, 0, 1e12, 0),
      plan: parsePlan(d.plan),
      stamina: num(d.stamina, 0, MAX_STAMINA_QUARTERS, MAX_STAMINA_QUARTERS),
      voucher: d.voucher === null ? null : num(d.voucher, 0, 7, 0),
      savedAt: num(d.savedAt, 0, 1e15, Date.now()),
    };
  } catch {
    return null;
  }
}

export function loadSave(storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): SaveGame | null {
  try { return parseSave(storage?.getItem(SAVE_KEY)); } catch { return null; }
}
export function writeSave(save: SaveGame, storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage): void {
  try { storage?.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* storage full or private mode */ }
}
export function clearSave(storage: Pick<Storage, "removeItem"> | undefined = globalThis.localStorage): void {
  try { storage?.removeItem(SAVE_KEY); } catch { /* ignore */ }
}
