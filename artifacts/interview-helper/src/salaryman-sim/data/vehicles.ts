/**
 * Scooters (user, Dec 18): ORIGINAL PAINT sells classic step-through scooters, electric or a gas two-stroke (three times
 * the price), in the classic 1960s 150 colors (white, red, yellow, blue) plus mint and black. Each scooter you own keeps
 * its condition, paint and add-ons on the device; riding wears it, the shop repairs and customizes it. Your DRIVING
 * skill grows with every tile ridden: faster, steadier, less wear. All names are working names (renamable).
 */
export type Engine = "electric" | "gas";
export const PAINTS: Record<string, { name: string; hex: number }> = {
  bianco: { name: "BIANCO", hex: 0xece6d6 },
  rosso: { name: "ROSSO", hex: 0xc8322e },
  giallo: { name: "GIALLO", hex: 0xe8c23a },
  azzurro: { name: "AZZURRO", hex: 0x6fa6d4 },
  mint: { name: "MINT", hex: 0x8fd6c2 },
  nero: { name: "NERO", hex: 0x1c1d20 },
};
export const MODS: Record<string, string> = { rack: "CHROME RACK", screen: "WINDSCREEN", spare: "SPARE WHEEL", whitewall: "WHITEWALL TIRES" };

export type Scooter = { paint: string; engine: Engine; cond: number; mods: string[]; charge?: number; body?: "cart" };
const KEY = "salaryman.sim.scooters";
const DRIVE_KEY = "salaryman.sim.driving";

/** From the shop's `use` string: ride:<paint>[:gas]. */
export function parseRide(use: string): { paint: string; engine: Engine; body?: "cart" } {
  const [, paint = "mint", eng] = use.split(":");
  // golf carts (user, Dec 18: "original paint will also sell in game golf carts"): ride:<paint>:cart, always electric
  if (eng === "cart") return { paint, engine: "electric", body: "cart" };
  return { paint, engine: eng === "gas" ? "gas" : "electric" };
}
export const isCart = (s: Scooter) => s.body === "cart";
export function loadScooters(): Record<string, Scooter> {
  try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Scooter>; } catch { return {}; }
}
export function saveScooters(s: Record<string, Scooter>) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } }
/** The scooter in your hand, created fresh from its shop spec the first time. */
export function scooterFor(all: Record<string, Scooter>, item: string, use: string): Scooter {
  return all[item] ?? { ...parseRide(use), cond: 100, mods: [] };
}
/** What the scene draws: paint, engine and add-ons in one string. */
// a golf cart travels as an extra "cart" mark among the add-ons, so the shared presence and parking need no change
export const rideLook = (s: Scooter) => `${s.paint}|${s.engine}|${[...s.mods, ...(isCart(s) ? ["cart"] : [])].join(",")}`;

// DRIVING: tiles ridden, levels 0-10 (each level needs more road: 150, 600, 1350 ... tiles)
export function loadDriving(): number { try { return Number(localStorage.getItem(DRIVE_KEY) ?? 0) || 0; } catch { return 0; } }
export function saveDriving(t: number) { try { localStorage.setItem(DRIVE_KEY, String(Math.round(t))); } catch { /* ignore */ } }
export const drivingLevel = (tiles: number) => Math.min(10, Math.floor(Math.sqrt(Math.max(0, tiles) / 150)));
export const tilesForLevel = (lvl: number) => 150 * lvl * lvl;

/** Ride pace (lower is faster): gas is quicker, skill adds 2% a level, a worn scooter crawls. */
export function ridePace(s: Scooter, level: number): number {
  const base = isCart(s) ? 0.5 : s.engine === "gas" ? 0.38 : 0.45; // a cart is a little slower than a scooter
  const worn = s.cond < 30 ? 1 + (30 - s.cond) / 60 : 1;
  return base * (1 - 0.02 * level) * worn;
}
/** Condition lost per tile: gas wears faster, skill wears it less (5% a level). */
export const wearPerTile = (s: Scooter, level: number) => (s.engine === "gas" ? 0.03 : 0.02) * (1 - 0.05 * level);
/** A repair costs by the damage: ƒ8 a point (gas ƒ14), at least ƒ50. */
export const repairCost = (s: Scooter) => Math.max(50, Math.round((100 - s.cond) * (isCart(s) ? 12 : s.engine === "gas" ? 14 : 8)));

// CHARGE: the electric runs on its battery, the two-stroke on its tank, both 0-100 (a full one rides about 2,000 tiles
// electric, 2,500 gas). The electric charges itself while parked (empty to full in 30 minutes, also while you are away);
// the gas one is filled at ORIGINAL PAINT (FILL UP, priced by what the tank takes).
export const chargeOf = (s: Scooter) => (typeof s.charge === "number" ? s.charge : 100);
export const drainPerTile = (s: Scooter) => (s.engine === "gas" ? 0.04 : 0.05);
export const CHARGE_FULL_MS = 30 * 60_000;
/** Battery gained by an electric parked for `ms`. Gas never charges by itself. */
export const parkedCharge = (s: Scooter, ms: number) => (s.engine === "electric" ? Math.min(100, chargeOf(s) + (Math.max(0, ms) / CHARGE_FULL_MS) * 100) : chargeOf(s));
/** A fill-up: ƒ1.50 a point of tank, at least ƒ20. */
export const fuelCost = (s: Scooter) => Math.max(20, Math.round((100 - chargeOf(s)) * 1.5));
export const chargeLabel = (s: Scooter) => `${s.engine === "gas" ? "FUEL" : "BATTERY"} ${Math.round(chargeOf(s))}%`;

// STEALING A PARKED RIDE (user, Dec 18: "stealing an unattended scooter"; "lockpick skill makes it harder to actually pull
// it off"): only with a LOCKPICK in hand, and the odds are poor until TECH and HANDS grow. A gas 150's ignition is tougher,
// a cart's easier. A slip can snap the pick.
export function hotwireOdds(tech: number, hands: number, sprite: string): number {
  const base = 0.03 + tech * 0.05 + hands * 0.04;
  const kind = /_gas_/.test(sprite) ? 0.8 : /cart/.test(sprite) ? 1.15 : 1;
  return Math.max(0.02, Math.min(0.6, base * kind));
}
export const PICK_BREAKS = 0.35;
export const HOTWIRE_FINE = 750;
/** The shop's name and use for a parked ride's sprite (scooter-<paint>_<engine>_<mods>), so a stolen ride rides like a bought one. */
export function rideFromSprite(sprite: string): { paint: string; engine: Engine; cart: boolean; mods: string[] } | null {
  const m = /^scooter-([a-z]+)_(electric|gas)_([a-z,]*)$/.exec(sprite);
  if (!m) return null;
  const mods = m[3] ? m[3].split(",").filter(Boolean) : [];
  return { paint: m[1], engine: m[2] as Engine, cart: mods.includes("cart"), mods: mods.filter((x) => x !== "cart") };
}


/** The B1 crews' three-wheel cargo trucks (user, Dec 19: "the piaggio Ape for the basement crews for deliveries,
 *  some electric some gas"): couriers and the trash crew drive one, each person always the same truck, about half
 *  electric and half gas, in the crew paints. Look string for the renderer: "paint|engine|ape". */
export const CREW_TRUCK_PAINTS = ["giallo", "bianco", "azzurro", "mint", "rosso"] as const;
export function crewTruck(personId: string): string {
  let h = 2166136261;
  for (let i = 0; i < personId.length; i++) { h ^= personId.charCodeAt(i); h = Math.imul(h, 16777619); }
  h >>>= 0;
  const paint = CREW_TRUCK_PAINTS[h % CREW_TRUCK_PAINTS.length];
  const engine = (h >>> 8) % 2 === 0 ? "electric" : "gas";
  return `${paint}|${engine}|ape`;
}
