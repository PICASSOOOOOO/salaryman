/** Pay and stamina rules for the sim. Content numbers live here, not in the game loop. */
export const DAILY_WAGE_FIAT = 50; // placeholder daily wage until jobs set it
export const HOURS_PER_DAY = 24;

/** A daily wage is paid out by the hour: wage / 24. */
export const hourlyPay = (dailyFiat: number) => dailyFiat / HOURS_PER_DAY;

/** Stamina is counted in quarter hearts. */
export const HEARTS = 5;
export const QUARTERS_PER_HEART = 4;
export const MAX_STAMINA_QUARTERS = HEARTS * QUARTERS_PER_HEART;
/** One quarter heart is spent per 2 minutes of walking (the sim runs 60 ticks a second). */
export const TICKS_PER_QUARTER_SPENT = 60 * 120;
/** One full heart comes back every real hour. */
export const MS_PER_HEART_EARNED = 60 * 60 * 1000;

/** Money is kept to the cent. What you hold rounds down; the fraction goes to the bank (Banco Ombra, owned by Pablo Corp). */
export const floorCents = (value: number) => Math.floor(value * 100 + 1e-6) / 100;
/** What you owe rounds up to the cent, in the bank's favor. */
export const ceilCents = (value: number) => Math.ceil(value * 100 - 1e-6) / 100;
export const fmtFiat = (value: number) => floorCents(value).toLocaleString(undefined, { minimumFractionDigits: Number.isInteger(floorCents(value)) ? 0 : 2, maximumFractionDigits: 2 });

// ---- Clinic bill and debt (mirrors the server rules in .agents/memory/debt-payment-plans.md and routes/credit.ts) ----
/** After passing out you rest at the clinic and cannot play for 15 minutes (real time). */
export const PASS_OUT_LOCK_MS = 15 * 60 * 1000;
export const lockRemainingMs = (lockUntil: number | null | undefined, now: number) => Math.max(0, (lockUntil ?? 0) - now);
/** Price of a Lumen Care Clinic stay. */
export const CLINIC_FEE_FIAT = 5000; // was ƒ500 (user, Dec 17: "health care is too cheap")
/** New players start at an average credit score until the credit system is wired in. */
export const DEFAULT_CREDIT_SCORE = 680;
export const HOURS_PER_YEAR = 365 * 24;

/** Same anchors as the server: 800 -> 8%, 680 -> 18%, 400 -> 36% (in basis points). */
export function aprBpsFromScore(score: number): number {
  if (score >= 800) return 800;
  if (score <= 400) return 3600;
  if (score >= 680) return Math.round(800 + (800 - score) * (1000 / 120));
  return Math.round(1800 + (680 - score) * (1800 / 280));
}

/** An involuntary charge takes cash first, then the bank; whatever is left becomes debt to Banco Ombra. */
export function splitCharge(amount: number, cash: number, bank: number) {
  const fromCash = Math.min(Math.max(0, cash), amount);
  const fromBank = Math.min(Math.max(0, bank), amount - fromCash);
  return { fromCash, fromBank, toDebt: amount - fromCash - fromBank };
}

/** Interest on debt for a number of hours at an APR (simple hourly compounding). */
export function accrueInterest(debt: number, aprBps: number, hours = 1) {
  if (debt <= 0) return debt;
  return debt * Math.pow(1 + aprBps / 10_000 / HOURS_PER_YEAR, hours);
}

/** Sitting with no work done restores one quarter heart every 30 seconds (the sim runs 60 ticks a second). */
export const TICKS_PER_QUARTER_RESTED = 60 * 30;

/** Standing idle in the browser this long (real time, no input) starts wearing stamina down. A bed or bench rest, or logging off, never does. */
export const IDLE_GRACE_MS = 10 * 60 * 1000;
