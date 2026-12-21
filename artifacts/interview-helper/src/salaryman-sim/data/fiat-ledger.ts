/**
 * Where a player's ƒ came from (user, Dec 17: "keep track of which fiat is ours and which is real money, because the
 * fiat I ask for buys me power in game, which takes away from a non-owner putting money in"). Every ƒ that enters
 * a player's hands is tagged by source, saved with the account save, and shown at the Banco Ombra teller:
 * - EARNED: wages, jobs, tips, crew work, anything won by playing.
 * - HOUSE: ƒ the house hands out (staff grants, the owner's Pablo Corp profit): "ours".
 * - DEV TOKENS: real money (bought as dev tokens in the app's fiat menu, then brought into the tower).
 * - BONUS: what the player paid for salaryman plans, credited monthly (user, Dec 19). In-game only, never cashable.
 * - HUSTLE: what the player's AI agents make (user, Dec 22). In-game only, never cashable.
 */
export const LEDGER_KEY = "salaryman.sim.fiatLedger";
export type FiatSource = "earned" | "house" | "devTokens" | "bonus" | "hustle";
export type FiatLedger = Record<FiatSource, number>;
export const EMPTY_LEDGER: FiatLedger = { earned: 0, house: 0, devTokens: 0, bonus: 0, hustle: 0 };
export function loadLedger(): FiatLedger {
  try {
    const o = JSON.parse(localStorage.getItem(LEDGER_KEY) ?? "{}") as Partial<FiatLedger>;
    const n = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : 0);
    return { earned: n(o.earned), house: n(o.house), devTokens: n(o.devTokens), bonus: n(o.bonus), hustle: n(o.hustle) };
  } catch { return { ...EMPTY_LEDGER }; }
}
export function saveLedger(l: FiatLedger): void { try { localStorage.setItem(LEDGER_KEY, JSON.stringify(l)); } catch { /* private mode */ } }
export const record = (l: FiatLedger, source: FiatSource, amount: number): FiatLedger => (amount > 0 ? { ...l, [source]: l[source] + amount } : l);
/** Share of everything taken in that came from each source, 0-1. */
export function shares(l: FiatLedger): FiatLedger {
  const total = l.earned + l.house + l.devTokens + l.bonus + l.hustle;
  return total > 0 ? { earned: l.earned / total, house: l.house / total, devTokens: l.devTokens / total, bonus: l.bonus / total, hustle: l.hustle / total } : { ...EMPTY_LEDGER };
}

/** Dev tokens: real money bought in the app, brought into the tower (server-checked). */
const base = () => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
export async function devTokens(): Promise<{ available: number } | null> {
  try { const r = await fetch(`${base()}api/sim/world/dev-tokens`, { credentials: "include" }); return r.ok ? ((await r.json()) as { available: number }) : null; } catch { return null; }
}
export async function bringDevTokens(amount: number): Promise<{ ok: boolean; moved?: number; available?: number; error?: string }> {
  try {
    const r = await fetch(`${base()}api/sim/world/dev-tokens/bring`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ amount, requestId: `${Date.now()}-${Math.random().toString(36).slice(2)}` }) });
    return (await r.json()) as { ok: boolean; moved?: number; available?: number; error?: string };
  } catch { return { ok: false, error: "NETWORK" }; }
}

/** Plan bonus: what was paid for salaryman plans comes in as ƒ each month (ƒ10 a cent, the dev-token rate), once.
 *  The server keeps what has been credited, so a claim never pays twice. */
export async function claimPlanBonus(): Promise<{ credited: number; total: number; paidUsd: number } | null> {
  try { const r = await fetch(`${base()}api/sim/world/plan-bonus/claim`, { method: "POST", credentials: "include" }); return r.ok ? ((await r.json()) as { credited: number; total: number; paidUsd: number }) : null; } catch { return null; }
}

/** The owner's money report: real money in, what crossed into the tower, and what players took in by source. */
export type MoneyReport = { realMoney: { fiat: number; usd: number; buyers: number }; devTokensInTower: number; players: number; took: FiatLedger };
export async function moneyReport(): Promise<MoneyReport | null> {
  try { const r = await fetch(`${base()}api/sim/world/money-report`, { credentials: "include" }); return r.ok ? ((await r.json()) as MoneyReport) : null; } catch { return null; }
}

/** what ƒ is worth in real dollars: the same rate dev tokens are bought at (ƒ1,000 for $1, `FIAT_PER_USD` in the app) */
export const FIAT_PER_USD = 1_000;
export const usd = (fiat: number): string => {
  const d = fiat / FIAT_PER_USD;
  return `$${d.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
};
/** real money you could ask for (user, Dec 18: "only earned cash, not grant cash or Pablo Corp"): ƒ EARNED, never house ƒ,
 *  and never more than you hold. It is paid by the org you earned it with, through its own payroll (data/payouts.ts). */
export const withdrawable = (l: FiatLedger, held: number): number => Math.max(0, Math.min(l.earned, held));
export const CASH_OUT_OPEN = true;
