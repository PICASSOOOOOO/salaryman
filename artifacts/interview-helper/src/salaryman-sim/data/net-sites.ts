/**
 * The tower's net (user, Dec 19: "so the terminal has the interwebs?", "sure", "I guess how GTA has it, quick links"):
 * a home page of quick links on every terminal. ELEVEN AFTER ELEVEN's SECONDHAND, SHADOW SPACE's listings, and each
 * shop's own site, where anything can be ordered and a courier brings it (a 10% delivery fee).
 */
import { TRADES } from "./trades";
import { brandOf } from "./brands";

export type NetSite = { address: string; name: string; kind: "secondhand" | "realestate" | "shop"; shop?: string };
export const DELIVERY_FEE = 0.1;

const CLOSED = new Set(["Antique", "Phone", "Black Market", "Shadow Space", "Banco Ombra", "Hostel", "Law Office"]);
const host = (name: string) => name.replace(/[^A-Z0-9]/gi, "").toUpperCase();

export function netSites(): NetSite[] {
  const shops = Object.entries(TRADES)
    .filter(([k, t]) => !CLOSED.has(k) && !(t as { opens?: string }).opens && t.stock.some((s) => !s.service))
    .map(([k]) => { const n = brandOf(k).name; return { address: `${host(n)}://SHOP`, name: n, kind: "shop" as const, shop: k }; })
    .sort((a, b) => a.name.localeCompare(b.name));
  return [
    { address: "11AFTER11://SECONDHAND", name: "SECONDHAND", kind: "secondhand" },
    { address: "SHADOWSPACE://LISTINGS", name: "SHADOW SPACE · SUITES", kind: "realestate" },
    ...shops,
  ];
}
