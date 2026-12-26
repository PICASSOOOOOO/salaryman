/**
 * HUSTLE (user, Dec 22: a Foundable clip, AI agents each running a business in its own sandbox; "we need this type of
 * scale for this"; "yes and yes, build it all"): a player's fleet of AI agents, run from any terminal. Each agent has a
 * model, runs one business in its own sandbox and earns ƒ every real hour, more as it levels. The tower's own shops run
 * on the same agents. An agent can also be put on a real task, which goes through the app's own PABLO agent (PABLO PRIME).
 * Income is tagged HUSTLE: in-game only, never cash-out money. Model names are working names; the user can rename any.
 */
import { TRADES } from "./trades";

export const HUSTLE_KEY = "salaryman.sim.hustle";
export type HustleModel = { id: string; name: string; hire: number; upkeep: number; earn: number; swing: number; note: string };
export const HUSTLE_MODELS: readonly HustleModel[] = [
  { id: "spark", name: "SPARK", hire: 1500, upkeep: 6, earn: 22, swing: 0.8, note: "FAST AND CHEAP · HIT OR MISS" },
  { id: "ledger", name: "LEDGER", hire: 6000, upkeep: 18, earn: 60, swing: 0.4, note: "STEADY · GOOD WITH NUMBERS" },
  { id: "oracle", name: "ORACLE", hire: 22000, upkeep: 55, earn: 170, swing: 0.25, note: "THE SMARTEST · COSTS THE MOST TO RUN" },
];
export const modelById = (id: string): HustleModel => HUSTLE_MODELS.find((m) => m.id === id) ?? HUSTLE_MODELS[0];

/** An agent's color in the office, by model. */
export const agentKind = (model: string): string => `agent-${({ spark: "ffb02e", ledger: "22e6ff", oracle: "ff2bd6" } as Record<string, string>)[model] ?? "22e6ff"}`;

export type HustleAgent = {
  id: string; model: string; business: string;
  /** a real registered business of the player's (their org), not a fictional one */
  real?: boolean;
  hiredAt: number;
  /** last whole hour (epoch hours) paid */
  paidHour: number;
  hours: number;
  earned: number;
  paused?: boolean;
  /** ideas (data/ip.ts): registered with LAWYERUP; a rival selling a copy; one you copied from a tower shop; the last hour looked at */
  registered?: boolean; copied?: { shop: string; since: number; until: number; /** it was already registered */ proof?: boolean }; copying?: { shop: string; until: number; sued?: boolean }; ipHour?: number;
  /** the last real task and its report */
  report?: { at: number; task: string; text: string; ok: boolean };
};

/** How many sandboxes a terminal model can run (by its price: better machines hold more). */
export const sandboxesFor = (price: number): number => (price >= 95000 ? 24 : price >= 60000 ? 16 : price >= 40000 ? 8 : price >= 15000 ? 4 : 2);
/** Hours away that still pay, like the owner's income: up to a day. */
export const MAX_BACK_HOURS = 24;
export const REAL_TASK_COOLDOWN_MS = 10 * 60_000;

/** Level 1 to 10: one level for each step of the square root of hours run. */
export const agentLevel = (hours: number): number => Math.min(10, 1 + Math.floor(Math.sqrt(hours / 6)));

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}
/** What one agent nets in one hour (epoch hour), at a price level: the same answer on every device. May be a loss. */
export function agentHour(a: Pick<HustleAgent, "id" | "model" | "hours">, hour: number, priceIndex = 1): number {
  const m = modelById(a.model);
  const luck = 1 + (hash(`${a.id}:${hour}`) * 2 - 1) * m.swing;
  return Math.round((m.earn * (1 + 0.12 * (agentLevel(a.hours) - 1)) * luck - m.upkeep) * priceIndex);
}

/** The same hour after copycats: one selling your idea takes 35% of what a good hour makes, one you copied adds 30%. */
export function agentTake(a: HustleAgent, hour: number, priceIndex = 1): number {
  const net = agentHour(a, hour, priceIndex), at = hour * 3_600_000;
  if (net <= 0) return net;
  return Math.round(net * (a.copied && at >= a.copied.since && at <= a.copied.until ? 0.65 : 1) * (a.copying && at <= a.copying.until ? 1.3 : 1));
}

/** Pay every agent for the whole hours since it was last paid. Only the first `slots` agents have a sandbox to run in. */
export function settle(agents: HustleAgent[], now: number, slots: number, priceIndex = 1): { agents: HustleAgent[]; net: number } {
  const hourNow = Math.floor(now / 3_600_000);
  let net = 0;
  let changed = false;
  const next = agents.map((a, i) => {
    if (a.paidHour >= hourNow) return a;
    changed = true;
    if (a.paused || i >= slots) return { ...a, paidHour: hourNow };
    let hours = a.hours, got = 0;
    for (let h = Math.max(a.paidHour, hourNow - MAX_BACK_HOURS) + 1; h <= hourNow; h++) { got += agentTake({ ...a, hours }, h, priceIndex); hours++; }
    net += got;
    return { ...a, paidHour: hourNow, hours, earned: a.earned + got };
  });
  return { agents: changed ? next : agents, net };
}

/** One line for the MONITOR: what an agent is doing now, and what this hour brings. */
export function agentStatus(a: HustleAgent, index: number, slots: number, busyId: string | null, now: number, priceIndex = 1): { text: string; state: "working" | "task" | "idle" } {
  if (busyId === a.id) return { text: "ON A REAL TASK", state: "task" };
  if (a.paused) return { text: "PAUSED", state: "idle" };
  if (index >= slots) return { text: "NO SANDBOX · NEEDS A BIGGER TERMINAL", state: "idle" };
  const net = agentTake(a, Math.floor(now / 3_600_000) + 1, priceIndex);
  return { text: `${a.copied ? "BEING COPIED" : "RUNNING"} · ${net < 0 ? "−" : "+"}ƒ${Math.abs(net).toLocaleString("en-US")} THIS HOUR`, state: "working" };
}

export function newAgent(model: string, business: string, real: boolean, now: number): HustleAgent {
  return { id: `ag-${now.toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`, model, business: business.slice(0, 40), real: real || undefined, hiredAt: now, paidHour: Math.floor(now / 3_600_000), hours: 0, earned: 0 };
}

/** Fictional businesses an agent can start. */
export const HUSTLE_BUSINESSES: readonly string[] = ["ONLINE STORE", "AD AGENCY", "TRANSLATION DESK", "PRICE WATCH", "TICKET RESALE", "NEWSLETTER", "DATA CLEANUP", "SUPPORT LINE"];

/** The tower's shops run on the same agents: one each, its model fixed by the shop, running since the economy opened. */
export function towerAgents(now: number, priceIndex = 1): Array<{ shop: string; model: HustleModel; level: number; hour: number }> {
  const hour = Math.floor(now / 3_600_000);
  return Object.keys(TRADES).filter((t) => t !== "Black Market").map((shop) => {
    const r = hash(`shop:${shop}`);
    const model = HUSTLE_MODELS[r < 0.4 ? 0 : r < 0.8 ? 1 : 2];
    const hours = 40 + Math.floor(hash(`age:${shop}`) * 400);
    return { shop, model, level: agentLevel(hours), hour: agentHour({ id: `shop:${shop}`, model: model.id, hours }, hour, priceIndex) };
  }).sort((a, b) => b.hour - a.hour);
}

export function loadHustle(): HustleAgent[] {
  try {
    const l = JSON.parse(localStorage.getItem(HUSTLE_KEY) ?? "[]") as HustleAgent[];
    return Array.isArray(l) ? l.filter((a) => a && typeof a.id === "string" && Number.isFinite(a.paidHour) && Number.isFinite(a.hours) && Number.isFinite(a.earned)) : [];
  } catch { return []; }
}
export function saveHustle(l: HustleAgent[]): void { try { localStorage.setItem(HUSTLE_KEY, JSON.stringify(l)); } catch { /* private mode */ } }

const base = () => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
/** A real task: a real AI call through the app's PABLO agent, which keeps its own limits. */
export async function runRealTask(a: HustleAgent, task: string): Promise<{ ok: boolean; text: string }> {
  try {
    const goal = `You run ${a.business}${a.real ? ", the user's real business" : ", a small business"}, on the user's behalf. Do this task and report back in three or four short sentences. Prepare drafts only: do not send, publish, spend or contact anyone. Task: ${task.slice(0, 400)}`;
    const r = await fetch(`${base()}api/pablo/agent/run`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ goal }) });
    if (!r.ok) return { ok: false, text: r.status === 429 ? "PABLO is swamped. Try again later." : "Couldn't get through to PABLO." };
    const j = (await r.json()) as { run?: { status?: string; summary?: string } };
    return { ok: j.run?.status === "done", text: (j.run?.summary ?? "Done.").slice(0, 1200) };
  } catch { return { ok: false, text: "The line to PABLO is down." }; }
}
