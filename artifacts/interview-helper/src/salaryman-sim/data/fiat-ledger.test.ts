import { describe, expect, it } from "vitest";
import { EMPTY_LEDGER, record, shares } from "./fiat-ledger";
describe("fiat ledger", () => {
  it("tags ƒ by source", () => {
    let l = record({ ...EMPTY_LEDGER }, "earned", 300);
    l = record(l, "devTokens", 700);
    l = record(l, "house", -5);
    expect(l).toEqual({ earned: 300, house: 0, devTokens: 700, bonus: 0, hustle: 0 });
    expect(record(l, "bonus", 500).bonus).toBe(500);
    expect(shares(l).devTokens).toBeCloseTo(0.7);
  });
});
