// Shop shelves shared by the whole city (user, Dec 17: "every purchase is unique"): the server holds the stock; a buy
// is taken off the server's shelf first, so the last coffee goes to one player only.
const base = () => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
const tz = () => -new Date().getTimezoneOffset();
export type ServerShelf = { shop: string; item: string; count: number; next: number };
export async function fetchShelves(): Promise<ServerShelf[] | null> {
  try {
    const r = await fetch(`${base()}api/sim/world/shelves?tz=${tz()}`, { credentials: "include" });
    return r.ok ? ((await r.json()) as { shelves: ServerShelf[] }).shelves : null;
  } catch { return null; }
}
/** Take one off the city's shelf. null when the server cannot be reached (the device shelf decides then). */
export async function buyFromShelf(shop: string, item: string, cap: number): Promise<{ ok: boolean; left: number; next?: number } | null> {
  try {
    const r = await fetch(`${base()}api/sim/world/shelves/buy`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shop, item, cap }) });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}
export async function restockOnServer(shop: string): Promise<void> {
  try { await fetch(`${base()}api/sim/world/shelves/restock`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ shop }) }); } catch { /* offline */ }
}
