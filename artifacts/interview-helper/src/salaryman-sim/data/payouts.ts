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
/** what is still yours to ask an org for: earned there, less what was asked (open or paid) */
export function askable(e: EarnedByOrg, mine: Payout[], orgId: number): number {
  const asked = mine.filter((p) => p.orgId === orgId && p.status !== "declined").reduce((s, p) => s + p.amount, 0);
  return Math.max(0, Math.floor((e[orgId]?.earned ?? 0) - asked));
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
