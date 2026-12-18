/**
 * Deals between players (user, Dec 17: players lend to and invest in each other). Offer ƒ to someone standing on the
 * same floor: a LOAN (they pay back more, by a date) or an INVESTMENT in their business (a bigger return, a longer
 * wait). The server keeps the deal and guards every step; your own cash moves on this side when it says yes.
 */
export type Deal = { id: number; kind: "loan" | "invest"; mine: boolean; from: string; to: string; amount: number; owe: number; due: number; status: "offered" | "accepted" | "declined" | "cancelled" | "repaid" | "family" | "family-paid"; repaid: number; claimable: number };
/** The two offers a player can make, kept simple. */
export const OFFERS = [
  { kind: "loan" as const, label: "LEND ƒ1,000 · 10% BACK IN 3 DAYS", amount: 1_000, returnPct: 10, days: 3 },
  { kind: "invest" as const, label: "INVEST ƒ5,000 · 25% BACK IN 14 DAYS", amount: 5_000, returnPct: 25, days: 14 },
];
const base = () => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
const post = async (path: string, body: unknown) => {
  try {
    const r = await fetch(`${base()}api/sim/world/${path}`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
    return (await r.json()) as { ok?: boolean; pay?: number; error?: string; deal?: Deal };
  } catch { return { ok: false, error: "NETWORK" }; }
};
export async function listDeals(): Promise<Deal[] | null> {
  try { const r = await fetch(`${base()}api/sim/world/deals`, { credentials: "include" }); return r.ok ? ((await r.json()) as { deals: Deal[] }).deals : null; } catch { return null; }
}
export const offerDeal = (to: string, o: (typeof OFFERS)[number]) => post("deals", { to, kind: o.kind, amount: o.amount, returnPct: o.returnPct, days: o.days });
export const dealStep = (id: number, step: "accept" | "decline" | "cancel" | "repay" | "claim" | "family", amount?: number) => post(`deals/${id}/${step}`, amount ? { amount } : {});
export const late = (d: Deal, now: number) => (d.status === "accepted" || d.status === "family") && now > d.due && d.repaid < d.owe;
/** The family's cut when it buys a late debt from you: it pays you 80% of what is still owed. */
export const FAMILY_CUT = 0.2;
export const familyPays = (d: Deal) => Math.floor((d.owe - d.repaid) * (1 - FAMILY_CUT));
