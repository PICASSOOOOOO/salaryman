/**
 * Releases (user, Dec 20: "every week each store should have new items; big expensive ones innovate once a month, maybe
 * every 3 months, and you may find it hard to get something that came out months or years ago"; "it's meant for
 * collectors to find quality in the older pieces, classics"; "ORIGINAL PAINT is selling old style scooters and ACEs and
 * will have the different pre-1980 variants for sale as time goes on; the older classics are worth more second hand").
 *
 * ORIGINAL PAINT's rides come out in lines on a quarter calendar (real clock, the same for every city): each line is on
 * sale for two quarters, then leaves the showroom for good and is found only on SECONDHAND. The quality is close between
 * lines; age is what collectors pay for. Line names are working names; the user can rename any.
 */
import type { TradeItem } from "./trades";

/** Quarter 0 starts Dec 1, 2026; every quarter is three months. */
export const CALENDAR_START = Date.UTC(2026, 11, 1);
export function quarterOf(t = Date.now()): number {
  const d = new Date(t);
  return Math.floor(((d.getUTCFullYear() - 2026) * 12 + d.getUTCMonth() - 11) / 3);
}
export function quarterStart(q: number): Date { return new Date(Date.UTC(2026, 11 + q * 3, 1)); }
const MONTHS = ["JAN", "FEB", "MAR", "APR", "MAY", "JUN", "JUL", "AUG", "SEP", "OCT", "NOV", "DEC"];
export const quarterLabel = (q: number) => { const d = quarterStart(q); return `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`; };

export type RideLine = { id: string; label: string; year: number; from: number; to: number; items: TradeItem[] };
const PAINT_NAME: Record<string, string> = { bianco: "WHITE", rosso: "RED", giallo: "YELLOW", azzurro: "BLUE", mint: "MINT", nero: "MATTE BLACK" };
function line(id: string, label: string, year: number, from: number, specs: Array<[engine: "gas" | "electric" | "ape" | "apegas" | "cart", paints: string[], price: number]>): RideLine {
  const items: TradeItem[] = [];
  for (const [engine, paints, price] of specs) for (const p of paints) {
    const kind = engine === "gas" ? "GAS TWO-STROKE" : engine === "electric" ? "ELECTRIC" : engine === "cart" ? "ELECTRIC GOLF CART" : engine === "apegas" ? "GAS 3-WHEELER" : "ELECTRIC 3-WHEELER";
    const suffix = engine === "electric" ? " ELECTRIC" : engine === "apegas" ? " GAS" : "";
    items.push({ name: `${label}${suffix} ${p.toUpperCase()}`, price, note: `${kind} · ${PAINT_NAME[p] ?? p.toUpperCase()} · MODEL YEAR ${year}`, use: `ride:${p}:${engine}:${id}` });
  }
  return { id, label, year, from, to: from + 2, items };
}

/** The 1958 lineup already in the showroom (150s, ACEs, golf carts) is quarters 0-1; then a new line every quarter. */
export const LAUNCH_LINE = { id: "58", year: 1958, from: 0, to: 2 } as const;
export const RIDE_LINES: RideLine[] = [
  // the user's list (Dec 20): the sprints, the supers, the standard 150, the GS, the ET3, the 90, the 50, the mini, the VBA, the VM
  line("vm", "VM 125", 1953, 1, [["gas", ["mint", "bianco"], 62000]]),
  line("gs55", "GS 150", 1955, 1, [["gas", ["bianco", "nero"], 68000]]),
  line("vba", "VBA 150", 1959, 2, [["gas", ["azzurro", "mint"], 54000], ["electric", ["bianco"], 14000]]),
  line("std", "150 STANDARD", 1961, 2, [["gas", ["bianco", "rosso", "azzurro"], 50000]]),
  line("gs62", "GS 160", 1962, 3, [["gas", ["bianco", "rosso"], 70000]]),
  line("90", "90", 1963, 3, [["gas", ["rosso", "azzurro"], 34000], ["electric", ["giallo"], 9000]]),
  line("50", "50", 1963, 4, [["gas", ["bianco", "giallo"], 28000], ["electric", ["mint", "rosso"], 8000]]),
  line("sprint", "150 SPRINT", 1965, 4, [["gas", ["rosso", "bianco", "azzurro"], 56000]]),
  line("super", "150 SUPER", 1965, 5, [["gas", ["bianco", "nero"], 55000], ["electric", ["azzurro"], 14000]]),
  line("ace67", "ACE 67", 1967, 5, [["ape", ["giallo", "bianco"], 24000], ["apegas", ["rosso"], 70000]]),
  line("mini", "50 MINI", 1968, 6, [["gas", ["rosso", "mint"], 30000], ["electric", ["giallo"], 8500]]),
  line("cart76", "GOLF CART 76", 1976, 6, [["cart", ["bianco", "giallo"], 30000]]),
  line("et3", "125 ET3", 1976, 7, [["gas", ["nero", "rosso", "azzurro"], 60000], ["electric", ["bianco"], 15000]]),
];
/** The last line before 1980 stays in the showroom until more are added. */
const LAST_FROM = Math.max(...RIDE_LINES.map((l) => l.from));
export const RIDE_LINE_ITEMS: TradeItem[] = RIDE_LINES.flatMap((l) => l.items);

/** Which line a ride (by its shop `use`) belongs to: the launch line when it carries none. */
export function lineOfUse(use?: string): { id: string; year: number; from: number; to: number } {
  const id = use?.split(":")[3];
  const l = id ? RIDE_LINES.find((x) => x.id === id) : undefined;
  if (!l) return LAUNCH_LINE;
  return { ...l, to: l.from === LAST_FROM ? Number.POSITIVE_INFINITY : l.to };
}
/** On sale in the showroom this quarter? Items that are not rides are always on sale. */
export function onSale(item: TradeItem, t = Date.now()): boolean {
  if (!item.use?.startsWith("ride:")) return true;
  const l = lineOfUse(item.use); const q = quarterOf(t);
  return q >= l.from && q < l.to;
}
/** Quarters since the line left the showroom (0 while still on sale or not yet out). */
export function quartersRetired(use: string | undefined, t = Date.now()): number {
  const l = lineOfUse(use); return Math.max(0, quarterOf(t) - l.to + 1) * (Number.isFinite(l.to) ? 1 : 0);
}
/**
 * What a collector would pay: the list price, +10% for every quarter the line has been out of the showroom, and +1% for
 * every model year before 1980 (older reads as more classic), shaved by wear (condition).
 */
export function collectorValue(listPrice: number, use: string | undefined, cond = 100, t = Date.now()): number {
  const l = lineOfUse(use);
  const age = Math.max(0, 1980 - l.year) * 0.01;
  const out = quartersRetired(use, t) * 0.1;
  return Math.round(listPrice * (1 + out + (out > 0 ? age : 0)) * (0.5 + 0.5 * Math.max(0, Math.min(100, cond)) / 100));
}
