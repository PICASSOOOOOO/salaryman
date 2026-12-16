/**
 * Banco Ombra at the teller (user, Dec 16): loans, collateral, credit cards and a way to build credit.
 *  - A loan is cash now, repaid in installments (the same plan machinery as debt). The credit score sets the limit and
 *    the APR. Pledging valuables (gold, watches, an owned suite) raises the limit by 70% of their value and cuts the
 *    APR by a third; the bank holds them until the loan is paid, and keeps them if it defaults.
 *  - A card pays at any counter or machine when your cash runs short, up to its limit. Unpaid balances grow 1.5% an hour.
 *    A SECURED CARD (limit = the deposit you leave) is how a low score starts over.
 *  - Credit moves: every loan installment on time +3, a loan paid off +25 (as before), a card paid to zero +5,
 *    a card over 80% of its limit −2 an hour.
 */
export const COLLATERAL_VALUE: Record<string, number> = { "GOLD RING": 400, WATCH: 650, "GOLD COIN": 2100, "OLD CLOCK": 340, "RARE PRESSING": 180, GUITAR: 320, "TV SET": 520, "NEON SIGN": 900 };
export const COLLATERAL_SHARE = 0.7;

export function unsecuredLimit(credit: number): number {
  if (credit >= 800) return 10000;
  if (credit >= 740) return 5000;
  if (credit >= 680) return 2000;
  if (credit >= 600) return 500;
  return 0;
}
export function loanLimit(credit: number, pledged: number): number {
  return unsecuredLimit(credit) + Math.floor(pledged * COLLATERAL_SHARE);
}
/** A secured loan's APR is a third lower. */
export const securedApr = (aprBps: number, pledged: number) => (pledged > 0 ? Math.round(aprBps * 0.67) : aprBps);

export type Card = { limit: number; balance: number; secured: boolean; deposit: number; lastPaidAt: number };
export const CARD_HOURLY_RATE = 0.015;
/** An unsecured card needs credit 620+; its limit is half the unsecured loan limit (at least ƒ300). */
export function cardOffer(credit: number): number { return credit >= 620 ? Math.max(300, Math.floor(unsecuredLimit(credit) / 2)) : 0; }
export const SECURED_DEPOSITS = [100, 250, 500] as const;
export function cardRoom(c: Card | null): number { return c ? Math.max(0, c.limit - c.balance) : 0; }
export function accrueCard(c: Card, hours: number): Card {
  if (hours <= 0 || c.balance <= 0) return c;
  return { ...c, balance: Math.round(c.balance * Math.pow(1 + CARD_HOURLY_RATE, hours) * 100) / 100 };
}
export const BANK_KEY = "salaryman.bank";
export type BankState = { card: Card | null; pledged: string[] };
export function loadBank(): BankState {
  try { const b = JSON.parse(localStorage.getItem(BANK_KEY) ?? "null") as BankState | null; return b && Array.isArray(b.pledged) ? b : { card: null, pledged: [] }; } catch { return { card: null, pledged: [] }; }
}
