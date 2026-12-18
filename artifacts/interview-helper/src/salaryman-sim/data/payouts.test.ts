import { describe, expect, it } from "vitest";
import { addEarned, askable, unsettled, type Payout } from "./payouts";

const p = (id: number, orgId: number, amount: number, status: Payout["status"]): Payout => ({ id, userName: "A", orgId, orgName: "ORG", amount, usd: amount / 1000, status, createdAt: "", decidedAt: null });
describe("payouts", () => {
  it("only earned ƒ, less what was already asked for, by org", () => {
    const e = addEarned(addEarned({}, 7, "Picasso", 5000), 9, "Other", 2000);
    expect(askable(e, [p(1, 7, 3000, "paid"), p(2, 7, 1000, "declined")], 7)).toBe(2000);
    expect(askable(e, [], 9)).toBe(2000);
    expect(askable(e, [], 11)).toBe(0);
    // spent in the tower is spent: never more than you still hold, less what is already asked for
    expect(askable(e, [], 7, 1500)).toBe(1500);
    expect(askable(e, [p(3, 9, 1000, "requested")], 7, 1500)).toBe(500);
  });
  it("a paid request settles once", () => {
    const mine = [p(1, 7, 3000, "paid"), p(2, 7, 1000, "requested")];
    expect(unsettled(mine, []).map((x) => x.id)).toEqual([1]);
    expect(unsettled(mine, [1])).toEqual([]);
  });
});

import { protectedFiat, splitPayment } from "./payouts";
describe("earned ƒ is protected", () => {
  it("free ƒ first, then the card, then debt; earned ƒ is never spent", () => {
    const e = addEarned({}, 7, "Picasso", 3000);
    const protect = protectedFiat(e, [], 4000);
    expect(protect).toBe(3000);
    expect(splitPayment(500, 200, 3800, protect, 0)).toEqual({ fromCash: 200, fromBank: 300, fromCard: 0, toDebt: 0 });
    expect(splitPayment(1500, 200, 3800, protect, 300)).toEqual({ fromCash: 200, fromBank: 800, fromCard: 300, toDebt: 200 });
    // once paid out, that earned ƒ is no longer held back
    expect(protectedFiat(e, [p(1, 7, 3000, "paid")], 4000)).toBe(0);
  });
});
