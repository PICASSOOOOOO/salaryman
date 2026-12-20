/**
 * Supply (user, Dec 16: "the basements supply the shops"): every shop item has a shelf count. Buying takes one off.
 * Deliveries come up from the B1 dock (import and export) on the service elevators: every hour each shop's shelves are
 * topped up toward their capacity. Services (a haircut, a night's bunk) never run out. Saved on this device until the
 * tower's economy runs on the server.
 */
export const SHELF_CAP = 12;
export const RESTOCK_EVERY_MS = 60 * 60_000;
export const RESTOCK_PER_DELIVERY = 6;
/** Food and drink (water, juice, soda, snacks, meals) come in big cases and rarely run out (user, Dec 17). */
export const CONSUMABLE_CAP = 60;
/** Office goods and valuables are big-ticket: fewer on the floor. */
/** Vehicles are finite (user, Dec 19): three of each model to a city, never restocked; after that, SECONDHAND. */
export const FINITE = /^(\d{2,3} |GOLF CART|CARGO TRUCK|ACE |VM |VBA |GS )/;
export const VEHICLE_STOCK = 3;
export const capFor = (price: number, consumable = false, name = "") => (FINITE.test(name) ? VEHICLE_STOCK : consumable ? CONSUMABLE_CAP : price >= 1000 ? 2 : price >= 200 ? 5 : SHELF_CAP);
/** A delivery refills half the shelf (at least 6). */
export const perDelivery = (cap: number) => Math.max(RESTOCK_PER_DELIVERY, Math.ceil(cap / 2));
export const isConsumable = (it: { use?: string }) => !!it.use?.startsWith("regen:");
export type Shelves = { counts: Record<string, number>; lastDelivery: number };
export const SUPPLY_KEY = "salaryman.shelves";
const key = (shop: string, item: string) => `${shop}::${item}`;
export function loadShelves(): Shelves {
  try { const s = JSON.parse(localStorage.getItem(SUPPLY_KEY) ?? "null") as Shelves | null; return s && s.counts ? s : { counts: {}, lastDelivery: Date.now() }; } catch { return { counts: {}, lastDelivery: Date.now() }; }
}
export function onShelf(s: Shelves, shop: string, item: string, price: number, consumable = false): number {
  const v = s.counts[key(shop, item)];
  return v === undefined ? capFor(price, consumable, item) : v;
}
export function takeOne(s: Shelves, shop: string, item: string, price: number, consumable = false): Shelves | null {
  const have = onShelf(s, shop, item, price, consumable);
  if (have <= 0) return null;
  return { ...s, counts: { ...s.counts, [key(shop, item)]: have - 1 } };
}
/** Apply every delivery that has come up from the dock since the last one. */
export function deliver(s: Shelves, now: number, caps: (shopItemKey: string) => number): Shelves {
  const runs = Math.floor((now - s.lastDelivery) / RESTOCK_EVERY_MS);
  if (runs <= 0) return s;
  const counts: Record<string, number> = {};
  for (const [k, v] of Object.entries(s.counts)) counts[k] = FINITE.test(k.split("::")[1] ?? "") ? v : Math.min(caps(k), v + runs * perDelivery(caps(k)));
  return { counts, lastDelivery: s.lastDelivery + runs * RESTOCK_EVERY_MS };
}
export const minutesToDelivery = (s: Shelves, now: number) => Math.max(1, Math.ceil((s.lastDelivery + RESTOCK_EVERY_MS - now) / 60_000));

/** A B1 courier reached the counter (user, Dec 17: the basement businesses at work): that shop's shelves go up by one
 * delivery on the spot, on top of the hourly run that covers floors nobody is watching. */
export function restockShop(s: Shelves, shop: string, items: Array<{ name: string; price: number; service?: boolean; use?: string }>): Shelves {
  const counts = { ...s.counts };
  for (const it of items) {
    if (it.service || FINITE.test(it.name)) continue;
    const k = key(shop, it.name);
    const cap = capFor(it.price, isConsumable(it));
    counts[k] = Math.min(cap, (counts[k] ?? cap) + perDelivery(cap));
  }
  return { ...s, counts };
}
