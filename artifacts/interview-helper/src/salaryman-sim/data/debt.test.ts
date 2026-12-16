import { describe, expect, it } from "vitest";
import { enrollPlan, INSTALLMENT_GRACE_MS, INSTALLMENT_INTERVAL_MS, nextPayment, payPlan, quotePlan, tickPlan } from "./debt";

const H = INSTALLMENT_INTERVAL_MS;
describe("payment plans", () => {
  it("quotes like the server: 12 installments is a full year of APR", () => {
    expect(quotePlan(1000, 1800, 12)).toMatchObject({ totalInterest: 180, total: 1180, installment: 99 });
    expect(quotePlan(1000, 1800, 4).totalInterest).toBe(60);
  });
  it("enrolling carries the debt and sets the first due date an hour out", () => {
    const p = enrollPlan(1000, 1800, 4, 0)!;
    expect(p.balance).toBe(1060);
    expect(p.nextDueAt).toBe(H);
    expect(enrollPlan(0, 1800, 4, 0)).toBeNull();
  });
  it("a miss after the grace hour adds a 5% late fee", () => {
    const p = enrollPlan(1000, 1800, 4, 0)!;
    expect(tickPlan(p, H + INSTALLMENT_GRACE_MS).plan!.missed).toBe(0);
    const t = tickPlan(p, H + INSTALLMENT_GRACE_MS + 1).plan!;
    expect(t.missed).toBe(1);
    expect(t.balance).toBe(1060 + Math.round(p.installment * 0.05));
  });
  it("three misses default the plan and the balance returns as debt", () => {
    const p = enrollPlan(1000, 1800, 4, 0)!;
    const t = tickPlan(p, 10 * H);
    expect(t.plan).toBeNull();
    expect(t.defaultedAmount).toBeGreaterThan(1060);
  });
  it("paying an installment moves the due date, paying it all clears the plan", () => {
    const p = enrollPlan(1000, 1800, 4, 0)!;
    const a = payPlan(p, nextPayment(p));
    expect(a.plan!.nextDueAt).toBe(p.nextDueAt + H);
    expect(payPlan(a.plan!, 1_000_000).plan).toBeNull();
  });
});
