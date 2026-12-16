/**
 * Banco Ombra payment plans, ported from the server rules in artifacts/api-server/src/routes/credit.ts.
 * Pure functions so they can be tested and reused by a future Godot/Steam version.
 * One in-game day is one real hour: an installment falls due every hour, with one extra hour of grace.
 */
export const PLAN_TERMS = [4, 8, 12] as const;
export const INSTALLMENT_INTERVAL_MS = 3_600_000;
export const INSTALLMENT_GRACE_MS = 3_600_000;
export const PLAN_DEFAULT_AFTER_MISSED = 3;
export const PLAN_LATE_FEE_RATE = 0.05;

export type Plan = {
  balance: number;
  principal: number;
  aprBps: number;
  installment: number;
  term: number;
  paid: number;
  missed: number;
  nextDueAt: number;
  /** A loan taken at the teller (not restructured debt): on-time installments build credit. */
  loan?: boolean;
  /** Time between installments (default one hour). A mortgage is paid monthly. */
  intervalMs?: number;
  /** A mortgage: the suite it buys (Banco Ombra takes it back on default). */
  mortgageSlot?: string;
};
const intervalOf = (p: Plan) => p.intervalMs ?? INSTALLMENT_INTERVAL_MS;
const graceOf = (p: Plan) => (p.intervalMs ? 3 * 86_400_000 : INSTALLMENT_GRACE_MS);

/** What a plan of `term` installments would cost for `principal` at `aprBps` (12 installments = one year of APR). */
export function quotePlan(principal: number, aprBps: number, term: number) {
  const totalInterest = Math.round(principal * (aprBps / 10_000) * (term / 12));
  const total = principal + totalInterest;
  return { term, aprBps, totalInterest, total, installment: Math.ceil(total / term) };
}

/** Restructure the current debt into installments. The debt itself goes to zero; the plan carries it. */
export function enrollPlan(debt: number, aprBps: number, term: number, now: number): Plan | null {
  const principal = Math.round(debt);
  if (principal <= 0) return null;
  const q = quotePlan(principal, aprBps, term);
  return { balance: q.total, principal, aprBps, installment: q.installment, term, paid: 0, missed: 0, nextDueAt: now + INSTALLMENT_INTERVAL_MS };
}

/**
 * Apply every installment window the player skipped: each one costs a late fee (5% of an installment) and counts a miss.
 * After three misses the plan defaults: the remaining balance goes back to debt and the collectors resume.
 */
export function tickPlan(plan: Plan | null, now: number): { plan: Plan | null; defaultedAmount: number } {
  if (!plan || plan.balance <= 0) return { plan: null, defaultedAmount: 0 };
  let { balance, missed, nextDueAt } = plan;
  while (balance > 0 && missed < PLAN_DEFAULT_AFTER_MISSED && now > nextDueAt + graceOf(plan)) {
    missed += 1;
    balance += Math.round(plan.installment * PLAN_LATE_FEE_RATE);
    nextDueAt += intervalOf(plan);
  }
  if (missed >= PLAN_DEFAULT_AFTER_MISSED && balance > 0) return { plan: null, defaultedAmount: balance };
  return { plan: { ...plan, balance, missed, nextDueAt }, defaultedAmount: 0 };
}

/** Pay toward the plan (never more than the balance). A payment of at least one installment moves the due date forward one interval. */
export function payPlan(plan: Plan, amount: number): { plan: Plan | null; paid: number } {
  const paid = Math.max(0, Math.min(Math.round(amount), plan.balance));
  if (paid <= 0) return { plan, paid: 0 };
  const balance = plan.balance - paid;
  if (balance <= 0) return { plan: null, paid };
  const covers = paid >= Math.min(plan.installment, plan.balance);
  return { plan: { ...plan, balance, paid: plan.paid + paid, nextDueAt: covers ? plan.nextDueAt + intervalOf(plan) : plan.nextDueAt }, paid };
}

/** The amount the next payment should be: one installment, or whatever is left. */
export const nextPayment = (plan: Plan) => Math.min(plan.installment, plan.balance);

/**
 * Paying a plan off early skips the interest you have not reached yet: you owe what is left of the principal
 * (and any fees and interest already accrued), not the full term's interest.
 */
export function payoffAmount(plan: Plan): number {
  const totalInterest = Math.round(plan.principal * (plan.aprBps / 10_000) * (plan.term / 12));
  const total = plan.principal + totalInterest;
  if (total <= 0) return plan.balance;
  return Math.max(0, Math.ceil(plan.balance * (plan.principal / total)));
}
