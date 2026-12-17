/**
 * Supply (user, Dec 16: "the basements supply the shops"): every shop item has a shelf count. Buying takes one off.
 * Deliveries come up from the B1 dock (import and export) on the service elevators: every hour each shop's shelves are
 * topped up toward their capacity. Services (a haircut, a night's bunk) never run out. Saved on this device until the
 * tower's economy runs on the server.
 */
export const SHELF_CAP = 12;
export const RESTOCK_EVERY_MS = 60 * 60_000;
export const RESTOCK_PER_DELIVERY = 6;
/** Office goods and valuables are big-ticket: fewer on the floor. */
export const capFor = (price: number) => (price >= 1000 ? 2 : price >= 200 ? 5 : SHELF_CAP);
export type Shelves = { counts: Record<string, number>; lastDelivery: number };
export const SUPPLY_KEY = "salaryman.shelves";
const key = (shop: string, item: string) => `${shop}::${item}`;
export function loadShelves(): Shelves {
  try { const s = JSON.parse(localStorage.getItem(SUPPLY_KEY) ?? "null") as Shelves | null; return s && s.counts ? s : { counts: {}, lastDelivery: Date.now() }; } catch { return { counts: {}, lastDelivery: Date.now() }; }
}
export function onShelf(s: Shelves, shop: string, item: string, price: number): number {
  const v = s.counts[key(shop, item)];
  return v === undefined ? capFor(price) : v;
}
export function takeOne(s: Shelves, shop: string, item: string, price: number): Shelves | null {
  const have = onShelf(s, shop, item, price);
  if (have <= 0) return null;
  return { ...s, counts: { ...s.counts, [key(shop, item)]: have - 1 } };
}
/** Apply every delivery that has come up from the dock since the last one. */
export function deliver(s: Shelves, now: number, caps: (shopItemKey: string) => number): Shelves {
  const runs = Math.floor((now - s.lastDelivery) / RESTOCK_EVERY_MS);
  if (runs <= 0) return s;
  const counts: Record<string, number> = {};
  for (const [k, v] of Object.entries(s.counts)) counts[k] = Math.min(caps(k), v + runs * RESTOCK_PER_DELIVERY);
  return { counts, lastDelivery: s.lastDelivery + runs * RESTOCK_EVERY_MS };
}
export const minutesToDelivery = (s: Shelves, now: number) => Math.max(1, Math.ceil((s.lastDelivery + RESTOCK_EVERY_MS - now) / 60_000));

/** A B1 courier reached the counter (user, Dec 17: the basement businesses at work): that shop's shelves go up by one
 * delivery on the spot, on top of the hourly run that covers floors nobody is watching. */
export function restockShop(s: Shelves, shop: string, items: Array<{ name: string; price: number; service?: boolean }>): Shelves {
  const counts = { ...s.counts };
  for (const it of items) {
    if (it.service) continue;
    const k = key(shop, it.name);
    counts[k] = Math.min(capFor(it.price), (counts[k] ?? capFor(it.price)) + RESTOCK_PER_DELIVERY);
  }
  return { ...s, counts };
}
