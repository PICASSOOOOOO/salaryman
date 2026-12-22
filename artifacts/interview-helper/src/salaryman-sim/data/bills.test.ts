import { describe, expect, it } from "vitest";
import { answerBill, billAt, BILL_DUE_MS, deskFlags, misspell, billsOverdue, owes, type Bill } from "./bills";
import { BRANDS } from "./brands";
const brandNames = new Set(Object.values(BRANDS).map((b) => b.name));
const all: Bill[] = [];
for (let h = 0; h < 6000; h++) { const b = billAt("01-66", 500_000 + h, 12); if (b) all.push(b); }
describe("bills on the front desk", () => {
  it("come from real shops in business hours, about a third of them fakes", () => {
    expect(billAt("01-66", 1, 3)).toBeNull();
    const fakes = all.filter((b) => b.fake).length / all.length;
    expect(all.length / 6000).toBeGreaterThan(0.15); expect(fakes).toBeGreaterThan(0.28); expect(fakes).toBeLessThan(0.42);
    for (const b of all.filter((x) => !x.fake)) { expect(brandNames.has(b.from), b.from).toBe(true); expect(b.suite).toBe("01-66"); expect(b.how).not.toContain("CASH"); }
  });
  it("every fake can be caught by reading it", () => {
    for (const b of all.filter((x) => x.fake)) expect(!brandNames.has(b.from) || b.suite !== "01-66" || b.how.includes("CASH"), b.id).toBe(true);
    for (const n of brandNames) for (const r of [0, 0.3, 0.7, 0.99]) expect(misspell(n, r)).not.toBe(n);
  });
  it("paying a fake is a loss, refusing it a catch; refusing a real one makes it dearer", () => {
    const fake = all.find((b) => b.fake)!, real = all.find((b) => !b.fake)!, bs = [fake, real];
    expect(answerBill(bs, fake.id, true)).toMatchObject({ result: "scammed", pay: fake.amount });
    expect(answerBill(bs, fake.id, false)).toMatchObject({ result: "caught", pay: 0, bills: [real] });
    const late = answerBill(bs, real.id, false)!;
    expect(late.result).toBe("late"); expect(owes(late.bills[1])).toBeGreaterThan(real.amount);
    expect(billsOverdue(bs, real.at + BILL_DUE_MS * 400)).toEqual({ bills: [], collect: [real] });
  });
  it("a trained desk points out most fakes and never a real bill", () => {
    const f = all.filter((b) => b.fake);
    expect(f.filter((b) => deskFlags(b, 100)).length / f.length).toBeGreaterThan(0.8);
    expect(f.filter((b) => deskFlags(b, null)).length).toBe(0);
    expect(all.some((b) => !b.fake && deskFlags(b, 100))).toBe(false);
  });
});
