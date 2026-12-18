import { describe, expect, it } from "vitest";
import { OFFERS, familyPays, late, type Deal } from "./deals";
describe("deals", () => {
  it("offers are a loan and an investment, and lateness is about what is still owed", () => {
    expect(OFFERS.map((o) => o.kind)).toEqual(["loan", "invest"]);
    const d: Deal = { id: 1, kind: "loan", mine: false, from: "A", to: "B", amount: 1000, owe: 1100, due: 10, status: "accepted", repaid: 500, claimable: 0 };
    expect(late(d, 20)).toBe(true);
    expect(late({ ...d, repaid: 1100 }, 20)).toBe(false);
  });
});

describe("the family buys a late debt", () => {
  it("pays 80% of what is still owed, and the borrower stays late to the family", () => {
    const d = { id: 1, kind: "loan" as const, mine: true, from: "A", to: "B", amount: 1000, owe: 1100, due: 10, status: "family" as const, repaid: 100, claimable: 0 };
    expect(familyPays(d)).toBe(800);
    expect(late(d, 20)).toBe(true);
  });
});
