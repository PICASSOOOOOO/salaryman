/**
 * Cash-out as records only (user, Dec 18): only ƒ EARNED working for a real org can be asked for, never grants or Pablo
 * Corp (house) ƒ, and the org that owes it pays it through its own payroll, which issues the 1099 or the local forms ("we
 * don't get involved; we just want the system in place"). The sim keeps what you earned with each org; the city server
 * keeps the requests; the org's owner exports and marks them; a paid request leaves your Banco Ombra account.
 */
export const EARNED_KEY = "salaryman.sim.earnedByOrg";
export const SETTLED_KEY = "salaryman.sim.payoutsSettled";
export const MIN_PAYOUT = 1000;
export type EarnedByOrg = Record<string, { name: string; earned: number }>;
export type Payout = { id: number; userName: string; orgId: number; orgName: string; amount: number; usd: number; status: "requested" | "paid" | "declined"; createdAt: string; decidedAt: string | null };

export function loadEarned(): EarnedByOrg {
  try { const o = JSON.parse(localStorage.getItem(EARNED_KEY) ?? "{}") as EarnedByOrg; return o && typeof o === "object" ? o : {}; } catch { return {}; }
}
export function saveEarned(e: EarnedByOrg): void { try { localStorage.setItem(EARNED_KEY, JSON.stringify(e)); } catch { /* private mode */ } }
export const addEarned = (e: EarnedByOrg, orgId: number, name: string, amount: number): EarnedByOrg =>
  amount > 0 ? { ...e, [orgId]: { name, earned: (e[orgId]?.earned ?? 0) + amount } } : e;
/** what is still yours to ask an org for (user, Dec 18: "the earnings show up in fiat and can be used in game or cashed
 *  out for the remaining amount; they cash their check in game, it is dispersed in game first"): earned there, less what
 *  was asked (open or paid), and never more than you still hold: what you spent in the tower is spent. */
export function askable(e: EarnedByOrg, mine: Payout[], orgId: number, held = Infinity): number {
  const asked = mine.filter((p) => p.orgId === orgId && p.status !== "declined").reduce((s, p) => s + p.amount, 0);
  const open = mine.filter((p) => p.status === "requested").reduce((s, p) => s + p.amount, 0);
  return Math.max(0, Math.floor(Math.min((e[orgId]?.earned ?? 0) - asked, held - open)));
}
export function loadSettled(): number[] { try { const a = JSON.parse(localStorage.getItem(SETTLED_KEY) ?? "[]") as number[]; return Array.isArray(a) ? a : []; } catch { return []; } }
export function saveSettled(a: number[]): void { try { localStorage.setItem(SETTLED_KEY, JSON.stringify(a.slice(-500))); } catch { /* private mode */ } }
/** paid requests not yet taken out of the account here */
export const unsettled = (mine: Payout[], settled: number[]) => mine.filter((p) => p.status === "paid" && !settled.includes(p.id));

const base = () => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
export async function loadPayouts(): Promise<{ mine: Payout[]; toPay: Payout[] } | null> {
  try { const r = await fetch(`${base()}api/sim/world/payout-requests`, { credentials: "include" }); return r.ok ? ((await r.json()) as { mine: Payout[]; toPay: Payout[] }) : null; } catch { return null; }
}
export async function requestPayout(orgId: number, amount: number, earned: number): Promise<{ ok: boolean; error?: string }> {
  try {
    const r = await fetch(`${base()}api/sim/world/payout-requests`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orgId, amount, earned }) });
    const j = (await r.json()) as { ok?: boolean; error?: string };
    return { ok: !!j.ok, error: j.error };
  } catch { return { ok: false, error: "NO LINE TO THE CITY" }; }
}
export async function decidePayout(id: number, step: "paid" | "declined"): Promise<boolean> {
  try { const r = await fetch(`${base()}api/sim/world/payout-requests/${id}/${step}`, { method: "POST", credentials: "include" }); return r.ok; } catch { return false; }
}
export const csvUrl = () => `${base()}api/sim/world/payout-requests.csv`;

/** earned ƒ is protected (user, Dec 18: "earned money is protected as well, so you go into debt before spending earned
 *  money"): everything earned with real orgs and not yet paid out, never more than you hold */
export function protectedFiat(e: EarnedByOrg, mine: Payout[], held: number): number {
  let total = 0;
  for (const [id, v] of Object.entries(e)) total += Math.max(0, v.earned - mine.filter((p) => p.orgId === Number(id) && p.status === "paid").reduce((a, p) => a + p.amount, 0));
  return Math.max(0, Math.min(held, Math.floor(total)));
}
/** how a price is met: free ƒ first (cash, then bank), then the card, then debt; earned ƒ is never touched */
export function splitPayment(price: number, cash: number, bank: number, protect: number, cardRoom: number) {
  const free = Math.max(0, cash + bank - protect);
  const fromFree = Math.min(price, free);
  const fromCash = Math.min(fromFree, Math.max(0, cash));
  const fromBank = fromFree - fromCash;
  let rest = price - fromFree;
  const fromCard = Math.min(rest, Math.max(0, cardRoom)); rest -= fromCard;
  return { fromCash, fromBank, fromCard, toDebt: rest };
}

/** the player's choice (user, Dec 18: "if they want to spend it in the tower that's fine, but it's their choice"):
 *  off by default (earned ƒ is protected); on, purchases may use earned ƒ before debt */
export const SPEND_EARNED_KEY = "salaryman.sim.spendEarned";
export const loadSpendEarned = (): boolean => { try { return localStorage.getItem(SPEND_EARNED_KEY) === "1"; } catch { return false; } };
export const saveSpendEarned = (on: boolean): void => { try { localStorage.setItem(SPEND_EARNED_KEY, on ? "1" : "0"); } catch { /* private mode */ } };
