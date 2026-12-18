/**
 * Real enterprises in the tower (user, Dec 18): ORIGINAL PAINT is the owner's own real company. The owner claims it in
 * game, NPCs keep running it, players can send a real-sale inquiry (it reaches the owner as a notification, the only
 * messages the owner answers), and once its website is live the shop links to the real store.
 */
export type Enterprise = { brand: string; ownerName: string; mine: boolean; siteUrl: string | null; siteOn: boolean };
export type Enterprises = { canClaim: boolean; claimable: string[]; enterprises: Enterprise[] };
/** Which shop (trade) each real enterprise runs. */
export const ENTERPRISE_SHOP: Record<string, string> = { Vehicles: "ORIGINAL PAINT" };
const base = () => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
const post = async (path: string, body: unknown) => {
  try {
    const r = await fetch(`${base()}api/sim/world/enterprises/${path}`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = (await r.json().catch(() => ({}))) as { error?: string };
    return r.ok ? { ok: true as const } : { ok: false as const, error: j.error ?? "FAILED" };
  } catch { return { ok: false as const, error: "OFFLINE" }; }
};
export async function loadEnterprises(): Promise<Enterprises | null> {
  try { const r = await fetch(`${base()}api/sim/world/enterprises`, { credentials: "include" }); return r.ok ? ((await r.json()) as Enterprises) : null; } catch { return null; }
}
export const claimEnterprise = (brand: string) => post(`${encodeURIComponent(brand)}/claim`, {});
export const setEnterpriseSite = (brand: string, url: string, on: boolean) => post(`${encodeURIComponent(brand)}/site`, { url, on });
export const sendInquiry = (brand: string, model: string, note: string) => post(`${encodeURIComponent(brand)}/inquiry`, { model, note });
