import { COST_STRAIN } from "./strain";
import { costNow } from "./pablo-corp";
import { okImage, parseLogo, type DrawnLogo } from "./player-brand";
/**
 * Renting a suite from Pablo Corp Real Estate. Rules, from the tower notes:
 * every floor has eight suites; only vacant ones can be rented; rent is charged in FIAT,
 * a day's rent as a deposit, then hourly (daily rent / 24) from cash and then the bank.
 * Missing rent builds arrears; three days of arrears and the player is evicted and the arrears become debt.
 */
import { SHADOW_TOWER } from "./shadow-tower";
import type { TowerUnitSlot } from "../engine/types";
import { LOBBY_SHOPS, PLATE, businessAt, suitesFor, unitGeom } from "./tower-floors";

/** A suite's floor area from its walls (a tile is half a meter: four tiles a square meter). */
export const areaSqM = (index: number, lobby: boolean) => { const u = unitGeom(index, lobby ? PLATE.lobbyEdges : PLATE.upperEdges); return Math.round(((u.x1 - u.x0 + 1) * (u.y1 - u.y0 + 1)) / 4); };
/** The lobby's empty suites, priced at a premium for the foot traffic. */
const LOBBY_SLOTS: TowerUnitSlot[] = Array.from({ length: suitesFor(PLATE.lobbyEdges) }, (_, i) => i)
  .filter((i) => !LOBBY_SHOPS.some((l) => l.index === i))
  .map((i): TowerUnitSlot => {
    const sizeSqM = areaSqM(i, true);
    const rentFiatPerDay = Math.round(40 + sizeSqM * 1.6);
    return { id: `01-${String(i + 1).padStart(2, "0")}`, floorId: "01" as TowerUnitSlot["floorId"], unitNumber: i + 1, sizeSqM, rentFiatPerDay, buyPriceFiat: Math.round(rentFiatPerDay * 220 * COST_STRAIN), owner: { kind: "vacant" } as TowerUnitSlot["owner"], hallwayAccess: { cellId: "lobby", doorId: `slide-01-${String(i + 1).padStart(2, "0")}-0` } };
  });

export const EVICT_AFTER_DAYS = 3;
const HOUR_MS = 3600 * 1000;

export type Lease = { slotId: string; startedAt: number; paidThrough: number; arrears: number; /** Bought outright: no rent. */ owned?: boolean; /** what the holder named it: shown over the door */ name?: string; /** its logo: drawn in code, or an uploaded image */ logo?: DrawnLogo; logoImage?: string; /** the ready-made floor plan last ordered */ planId?: string; /** a company's suite the player works from (user, Dec 21): the company paid, no rent on the device */ company?: number; /** the public card at the door */ card?: { about: string; phone: string; access: "open" | "appointment" | "invite" } };

export function slotById(slotId: string): TowerUnitSlot | undefined {
  return SHADOW_TOWER.slots.find((s) => s.id === slotId) ?? LOBBY_SLOTS.find((s) => s.id === slotId);
}

/** Suites nobody holds: vacant in the tower plan and not already leased by the player. */
export function rentableSlots(leased: string | null, takenByOthers: ReadonlySet<string> | { has(id: string): boolean } = new Set()): TowerUnitSlot[] {
  // a suite whose business moved down to the lobby (or closed) stands empty, so it is for rent too
  const upstairs = SHADOW_TOWER.slots.filter((s) => s.id !== leased && !takenByOthers.has(s.id) && (s.owner.kind === "vacant" || !businessAt(s.floorId, s.unitNumber - 1)));
  return [...LOBBY_SLOTS.filter((s) => s.id !== leased && !takenByOthers.has(s.id)), ...upstairs];
}

export const hourlyRent = (slot: TowerUnitSlot) => (slot.rentFiatPerDay * costNow()) / 24; // rent follows the market (Dec 17)

/** Free to take: vacant in the plan, or its business has moved down to the lobby or closed. */
const isFree = (slot: TowerUnitSlot) => slot.owner.kind === "vacant" || (slot.floorId !== "01" && !businessAt(slot.floorId, slot.unitNumber - 1));

export type StartResult = { ok: false; reason: "taken" | "short" } | { ok: true; lease: Lease; fromCash: number; fromBank: number };

/** A day's rent up front, from cash first and then the bank. Never into debt: this spending is voluntary. */
/** A 30-day lease, paid up front, costs 20% less than renting day by day. After the term it rolls on day by day. */
export const LEASE_DAYS = 30;
/** Rent is quoted by the month (user, Dec 16): thirty days of the daily rate, the first month paid up front. */
export const LEASE_DISCOUNT = 1;
export const monthlyRent = (slot: { rentFiatPerDay: number }) => Math.round(slot.rentFiatPerDay * costNow() * LEASE_DAYS);
export const leasePrice = (slot: TowerUnitSlot) => monthlyRent(slot);
/**
 * Take a suite: rent (one day up front, then by the hour) or lease (30 days up front at 20% off).
 * From cash first and then the bank. Never into debt: this spending is voluntary.
 */
export function startLease(slotId: string, cash: number, bank: number, now: number, term: "rent" | "lease" = "rent"): StartResult {
  const slot = slotById(slotId);
  if (!slot || !isFree(slot)) return { ok: false, reason: "taken" };
  const deposit = term === "lease" ? leasePrice(slot) : slot.rentFiatPerDay;
  if (cash + bank < deposit) return { ok: false, reason: "short" };
  const fromCash = Math.min(cash, deposit);
  const fromBank = deposit - fromCash;
  return { ok: true, lease: { slotId, startedAt: now, paidThrough: now + (term === "lease" ? LEASE_DAYS : 1) * 24 * HOUR_MS, arrears: 0 }, fromCash, fromBank };
}

export type LeaseTick = { lease: Lease | null; fromCash: number; fromBank: number; debtAdded: number; evicted: boolean };

/** Charge every full hour since the lease was last paid up. Pay what the player can; the rest piles up as arrears. */
export function tickLease(lease: Lease | null, cash: number, bank: number, now: number): LeaseTick {
  if (!lease || lease.owned) return { lease, fromCash: 0, fromBank: 0, debtAdded: 0, evicted: false };
  const slot = slotById(lease.slotId);
  if (!slot) return { lease: null, fromCash: 0, fromBank: 0, debtAdded: 0, evicted: false };
  const hours = Math.floor((now - lease.paidThrough) / HOUR_MS);
  if (hours <= 0) return { lease, fromCash: 0, fromBank: 0, debtAdded: 0, evicted: false };
  const owed = hours * hourlyRent(slot) + lease.arrears;
  const fromCash = Math.min(cash, owed);
  const fromBank = Math.min(bank, owed - fromCash);
  const arrears = Math.max(0, +(owed - fromCash - fromBank).toFixed(2));
  const paidThrough = lease.paidThrough + hours * HOUR_MS;
  if (arrears >= slot.rentFiatPerDay * EVICT_AFTER_DAYS) {
    return { lease: null, fromCash, fromBank, debtAdded: Math.ceil(arrears), evicted: true };
  }
  return { lease: { ...lease, paidThrough, arrears }, fromCash, fromBank, debtAdded: 0, evicted: false };
}

export function parseLease(raw: unknown): Lease | null {
  const l = raw as Partial<Lease> | null;
  if (!l || typeof l.slotId !== "string" || !slotById(l.slotId)) return null;
  const n = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  return { slotId: l.slotId, startedAt: n(l.startedAt, Date.now()), paidThrough: n(l.paidThrough, Date.now()), arrears: Math.max(0, n(l.arrears, 0)), ...(l.owned === true ? { owned: true } : {}), ...(Number.isInteger(l.company) ? { company: l.company } : {}), ...(typeof l.name === "string" && l.name.trim() ? { name: suiteName(l.name) } : {}), ...(parseLogo(l.logo) ? { logo: parseLogo(l.logo) } : {}), ...(okImage(l.logoImage) ? { logoImage: l.logoImage } : {}) };
}

/** Buy a vacant suite outright: the full price from cash then bank, never into debt. No rent after that. */
export function buySuite(slotId: string, cash: number, bank: number, now: number): StartResult {
  const slot = slotById(slotId);
  if (!slot || !isFree(slot)) return { ok: false, reason: "taken" };
  if (cash + bank < slot.buyPriceFiat) return { ok: false, reason: "short" };
  const fromCash = Math.min(cash, slot.buyPriceFiat);
  return { ok: true, lease: { slotId, startedAt: now, paidThrough: now, arrears: 0, owned: true }, fromCash, fromBank: slot.buyPriceFiat - fromCash };
}

/**
 * Buying with a Banco Ombra mortgage (user, Dec 16): 20% down, the rest in monthly payments at the APR your credit
 * earns. Default (three missed payments) and the bank takes the suite back.
 */
export const MORTGAGE_DOWN = 0.2;
export const MORTGAGE_TERMS = [12, 24] as const;
export const MONTH_MS = 30 * 24 * HOUR_MS;
export const mortgageDown = (slot: { buyPriceFiat: number }) => Math.round(slot.buyPriceFiat * MORTGAGE_DOWN);
/** Suites come bare. A furnishing package (desk, chairs, lights, a cooler) costs about this much per square meter. */
export const FURNISH_PER_SQM = 45;
export const furnishPrice = (slot: { sizeSqM: number }) => Math.round(slot.sizeSqM * FURNISH_PER_SQM);

/** A suite name as typed: trimmed, upper case, at most 24 characters. */
export const suiteName = (raw: string) => raw.replace(/\s+/g, " ").trim().toUpperCase().slice(0, 24);
