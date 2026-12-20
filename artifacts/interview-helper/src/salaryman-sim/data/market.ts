/**
 * The second-hand marketplace (user, Dec 19: "only a finite amount of vehicles are available for sale, so there's a
 * secondary vehicle marketplace"; "make a second hand marketplace for people to sell and post whatever"). Working name
 * SECONDHAND (renamable). Anything you carry can be listed at your price; rides go with their whole record (parts,
 * paint, add-ons, charge). The city's server holds the listing and guards every step: an item sells once, the seller
 * collects the price less a 5% market fee.
 */
export type Listing = { id: number; item: string; kind: "ride" | "item"; data: string | null; note: string | null; price: number; status: "listed" | "sold" | "paid" | "withdrawn"; seller: string; mine: boolean; bought: boolean; buyer: string | null; at: number; collect: number };
export const MARKET_FEE = 0.05;
const base = () => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
const post = async (path: string, body: unknown) => {
  try {
    const r = await fetch(`${base()}api/sim/world/${path}`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}) });
    return (await r.json()) as { ok?: boolean; pay?: number; error?: string; listing?: Listing };
  } catch { return { ok: false, error: "NETWORK" }; }
};
export async function loadMarket(): Promise<Listing[] | null> {
  try { const r = await fetch(`${base()}api/sim/world/market`, { credentials: "include" }); return r.ok ? ((await r.json()) as { listings: Listing[] }).listings : null; } catch { return null; }
}
export const listItem = (item: string, price: number, note: string, ride?: string) => post("market", { item, price, note, kind: ride ? "ride" : "item", data: ride });
export const marketStep = (id: number, step: "buy" | "withdraw" | "collect") => post(`market/${id}/${step}`, {});
export const isRideName = (name: string) => /^(\d{2,3} |GOLF CART|CARGO TRUCK|ACE |VM |VBA |GS |RIVIERA)/.test(name);
/** A name nobody in your hands or case already uses: a second 150 ROSSO becomes 150 ROSSO #2. */
export function freeName(name: string, taken: readonly string[]): string {
  const root = name.replace(/ #\d+$/, "");
  if (!taken.includes(root)) return root;
  for (let n = 2; n < 50; n++) if (!taken.includes(`${root} #${n}`)) return `${root} #${n}`;
  return `${root} #${Date.now() % 1000}`;
}
