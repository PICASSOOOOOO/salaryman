import { describe, expect, it } from "vitest";
import { accrueCard, cardOffer, loanLimit, securedApr, unsecuredLimit } from "./banking";
describe("Banco Ombra", () => {
  it("limits follow the credit score and collateral", () => {
    expect(unsecuredLimit(590)).toBe(0);
    expect(loanLimit(700, 1000)).toBe(2700);
    expect(securedApr(1800, 400)).toBe(1206);
  });
  it("cards and interest", () => {
    expect(cardOffer(600)).toBe(0);
    expect(cardOffer(700)).toBe(1000);
    expect(accrueCard({ limit: 500, balance: 100, secured: true, deposit: 500, lastPaidAt: 0 }, 2).balance).toBeCloseTo(103.02);
  });
});
