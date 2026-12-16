/**
 * Renting a suite from Pablo Corp Real Estate. Rules, from the tower notes:
 * every floor has eight suites; only vacant ones can be rented; rent is charged in FIAT,
 * a day's rent as a deposit, then hourly (daily rent / 24) from cash and then the bank.
 * Missing rent builds arrears; three days of arrears and the player is evicted and the arrears become debt.
 */
import { SHADOW_TOWER } from "./shadow-tower";
import type { TowerUnitSlot } from "../engine/types";

export const EVICT_AFTER_DAYS = 3;
const HOUR_MS = 3600 * 1000;

export type Lease = { slotId: string; startedAt: number; paidThrough: number; arrears: number; /** Bought outright: no rent. */ owned?: boolean };

export function slotById(slotId: string): TowerUnitSlot | undefined {
  return SHADOW_TOWER.slots.find((s) => s.id === slotId);
}

/** Suites nobody holds: vacant in the tower plan and not already leased by the player. */
export function rentableSlots(leased: string | null): TowerUnitSlot[] {
  return SHADOW_TOWER.slots.filter((s) => s.owner.kind === "vacant" && s.id !== leased);
}

export const hourlyRent = (slot: TowerUnitSlot) => slot.rentFiatPerDay / 24;

export type StartResult = { ok: false; reason: "taken" | "short" } | { ok: true; lease: Lease; fromCash: number; fromBank: number };

/** A day's rent up front, from cash first and then the bank. Never into debt: this spending is voluntary. */
export function startLease(slotId: string, cash: number, bank: number, now: number): StartResult {
  const slot = slotById(slotId);
  if (!slot || slot.owner.kind !== "vacant") return { ok: false, reason: "taken" };
  const deposit = slot.rentFiatPerDay;
  if (cash + bank < deposit) return { ok: false, reason: "short" };
  const fromCash = Math.min(cash, deposit);
  const fromBank = deposit - fromCash;
  return { ok: true, lease: { slotId, startedAt: now, paidThrough: now + 24 * HOUR_MS, arrears: 0 }, fromCash, fromBank };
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
  return { slotId: l.slotId, startedAt: n(l.startedAt, Date.now()), paidThrough: n(l.paidThrough, Date.now()), arrears: Math.max(0, n(l.arrears, 0)), ...(l.owned === true ? { owned: true } : {}) };
}

/** Buy a vacant suite outright: the full price from cash then bank, never into debt. No rent after that. */
export function buySuite(slotId: string, cash: number, bank: number, now: number): StartResult {
  const slot = slotById(slotId);
  if (!slot || slot.owner.kind !== "vacant") return { ok: false, reason: "taken" };
  if (cash + bank < slot.buyPriceFiat) return { ok: false, reason: "short" };
  const fromCash = Math.min(cash, slot.buyPriceFiat);
  return { ok: true, lease: { slotId, startedAt: now, paidThrough: now, arrears: 0, owned: true }, fromCash, fromBank: slot.buyPriceFiat - fromCash };
}
