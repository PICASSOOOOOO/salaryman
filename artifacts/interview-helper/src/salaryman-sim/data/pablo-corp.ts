/**
 * Pablo Corp runs like any other business, real or not: it has to book a positive net profit every day.
 * Prices follow the money: inflation, and a bitcoin-linked fiat swing, move rents and fees. The outside
 * city trades with the tower too (shipping, ads, collections, bank spread); that is an assumption to tune.
 * Everything here is deterministic from the day number, so it can be rebuilt, tested and audited.
 */
import { towerAgents } from "./hustle";
import { PATRON_COUNT, patronDaySpend } from "./patrons";
import { SHADOW_TOWER } from "./shadow-tower";
import { ROSTER } from "./roster";
import { dailyWage, towerBooks } from "./lives";

export const DAY_MS = 86_400_000;
const EPOCH = Date.UTC(2026, 0, 1);
export const dayOf = (now: number) => Math.floor((now - EPOCH) / DAY_MS);

function unit(seed: string): number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
  return (h >>> 0) / 4294967296;
}

// ---------- the money around us ----------
export const BTC_BASE = 100_000;
export const INFLATION_PER_DAY = 0.0003; // about 11% a year
const btcCache: number[] = [BTC_BASE];
/** Fiat per bitcoin: a bounded daily random walk (swings of up to 4% a day). Swap for a real feed later. */
export function btcFiat(day: number): number {
  const d = Math.max(0, day);
  for (let i = btcCache.length; i <= d; i++) {
    const step = (unit(`btc:${i}`) - 0.5) * 0.08;
    const pull = (BTC_BASE - btcCache[i - 1]) / BTC_BASE * 0.02;
    btcCache.push(Math.min(BTC_BASE * 3, Math.max(BTC_BASE / 3, btcCache[i - 1] * (1 + step + pull))));
  }
  return btcCache[d];
}
/**
 * The live bitcoin price (user, Dec 17: "make sure our economy follows bitcoin, and our own economy"): the server sends
 * the same live market the rest of salaryman uses (`getMarketIndex`), so the tower and the app move on one price.
 * Today's and later days follow it (BTC_BASE ƒ at BTC_ANCHOR_USD); the deterministic walk only fills in the past and
 * any time the feed is down.
 */
export const BTC_ANCHOR_USD = 100_000;
let liveBtcUsd: number | null = null;
export function setLiveBtcUsd(usd: number | null | undefined) { if (usd && usd > 0) liveBtcUsd = usd; }
export const liveBtc = () => liveBtcUsd;
const walkBtcFiat = btcFiat;
/** Fiat per bitcoin as the tower sees it: live when the market is reachable, otherwise the walk. */
export function marketBtcFiat(day: number, today = dayOf(Date.now())): number {
  return liveBtcUsd && day >= today ? BTC_BASE * (liveBtcUsd / BTC_ANCHOR_USD) : walkBtcFiat(day);
}
/** Inflation counts from the day the tower's economy went live (Dec 17, 2026), so today's prices are the base. */
export const ECONOMY_START_DAY = 350;
export const inflation = (day: number) => Math.pow(1 + INFLATION_PER_DAY, Math.max(0, day - ECONOMY_START_DAY));
/** One number for "how expensive things are today": inflation, with a fifth of prices moving with bitcoin. */
export const priceIndex = (day: number) => inflation(day) * (0.8 + 0.2 * Math.min(4, Math.max(0.25, marketBtcFiat(day) / BTC_BASE)));
/** Today's price level, the factor every shop price, rent and wage in the tower is multiplied by. */
export const priceNow = () => priceIndex(dayOf(Date.now()));
/** A list price, wage or fee at today's market (live bitcoin and the tower's inflation). */
export const atMarket = (n: number) => Math.max(1, Math.round(n * priceNow()));
import { COST_STRAIN } from "./strain";
export { COST_STRAIN };
export const costNow = () => priceNow() * COST_STRAIN;
export const atCost = (n: number) => Math.max(1, Math.round(n * costNow()));
export const macro = (now: number) => { const day = dayOf(now); return { day, btcFiat: Math.round(marketBtcFiat(day)), btcUsd: liveBtcUsd, inflation: inflation(day), priceIndex: priceIndex(day) }; };

// ---------- the company's books ----------
/** What the outside city pays Pablo Corp each day (shipping, ads, collections, bank spread, visitors). Tune against the real economy. */
export const OUTSIDE_TRADE_FIAT = 35_000; // raised from 17,500 (user, Dec 17: the owner "should be making bank")
/** Non-wage running costs per day: power, water, supplies and repairs. */
export const OPERATING_COSTS_FIAT = 4_200;
/** Pablo Corp's share of resident spending: the services it owns (clinic, bank, school, radio...). */
const SERVICE_SHARE = 0.3;
export const TARGET_MARGIN = 0.1;
/** Pablo Corp owns the land (user, Dec 18): on top of the fixed rent it takes a cut of every till the patrons fill. */
export const TURNOVER_RENT = 0.12;
/** Banco Ombra's fees (user, Dec 18: "banks also need to charge fees"): a cash machine withdrawal, a loan's set-up fee. */
export const ATM_FEE = 3;
export const LOAN_FEE = 0.02;
/** What the tower's people pay the bank in fees on an ordinary day, per person (machine fees, account fees, card fees). */
const FEES_PER_PERSON = 1.6;

export type Books = {
  day: number;
  priceIndex: number;
  revenue: { residentialRent: number; commercialRent: number; services: number; patrons: number; bankFees: number; agents: number; outsideTrade: number };
  costs: { wages: number; operating: number };
  totalRevenue: number;
  totalCosts: number;
  netProfit: number;
  margin: number;
};
const commercialRentBase = () => SHADOW_TOWER.slots.filter((s) => s.owner.kind === "npc").reduce((sum, s) => sum + s.rentFiatPerDay, 0);

/** The day's books at a given price level. Rents, wages and fees all move with prices; only the lever `rentFactor` (≤ 1.25 by affordability) is a choice. */
export function pabloBooks(day: number, rentFactor = 1): Books {
  const idx = priceIndex(day);
  const b = towerBooks(ROSTER);
  const residentialRent = (b.rentToHostel + b.rentToHotel + b.rentToRealEstate) * idx * rentFactor;
  const commercialRent = commercialRentBase() * idx * rentFactor;
  const services = b.spentInShops * SERVICE_SHARE * idx;
  const outsideTrade = OUTSIDE_TRADE_FIAT * idx;
  // patrons: Pablo Corp's own services take their share of what patrons spend, and the land takes a cut of the rest
  const spend = patronDaySpend() * idx;
  const patrons = spend * SERVICE_SHARE + spend * (1 - SERVICE_SHARE) * TURNOVER_RENT;
  const bankFees = (ROSTER.length + PATRON_COUNT) * FEES_PER_PERSON * idx;
  const wages = b.paidByPabloCorp * idx;
  const operating = OPERATING_COSTS_FIAT * idx;
  // the shops' own HUSTLE agents (user, Dec 22): their takings are a till like any other, so the land takes its cut
  const t0 = EPOCH + day * DAY_MS;
  let agentTill = 0;
  for (let h = 0; h < 24; h++) for (const a of towerAgents(t0 + h * 3_600_000, idx)) agentTill += Math.max(0, a.hour);
  const agents = agentTill * TURNOVER_RENT;
  const totalRevenue = residentialRent + commercialRent + services + patrons + bankFees + agents + outsideTrade;
  const totalCosts = wages + operating;
  const net = totalRevenue - totalCosts;
  const r = (x: number) => Math.round(x);
  return { day, priceIndex: idx, revenue: { residentialRent: r(residentialRent), commercialRent: r(commercialRent), services: r(services), patrons: r(patrons), bankFees: r(bankFees), agents: r(agents), outsideTrade: r(outsideTrade) }, costs: { wages: r(wages), operating: r(operating) }, totalRevenue: r(totalRevenue), totalCosts: r(totalCosts), netProfit: r(net), margin: totalRevenue ? net / totalRevenue : 0 };
}
/** The smallest rent factor that books the target margin, kept within what residents can afford (1.0 to 1.25). Null means the plan cannot balance without cutting wages. */
export function balancedRentFactor(day: number): number | null {
  for (let f = 1; f <= 1.25001; f += 0.01) if (pabloBooks(day, f).margin >= TARGET_MARGIN) return Math.round(f * 100) / 100;
  return null;
}
export const wageBillBy = (rank: string) => ROSTER.filter((n) => n.rank === rank).reduce((s, n) => s + dailyWage(n), 0);

/** Pull the live market from the city's server (every 10 minutes while the sim is open); the walk covers any gap. */
export async function refreshLiveBtc(base: string): Promise<number | null> {
  try {
    const r = await fetch(`${base}api/sim/world/macro`, { credentials: "include" });
    if (!r.ok) return null;
    const j = (await r.json()) as { btcUsd: number | null };
    setLiveBtcUsd(j.btcUsd);
    return j.btcUsd;
  } catch { return null; }
}
