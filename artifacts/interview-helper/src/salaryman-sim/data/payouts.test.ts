import { describe, expect, it } from "vitest";
import { addEarned, askable, unsettled, type Payout } from "./payouts";

const p = (id: number, orgId: number, amount: number, status: Payout["status"]): Payout => ({ id, userName: "A", orgId, orgName: "ORG", amount, usd: amount / 1000, status, createdAt: "", decidedAt: null });
describe("payouts", () => {
  it("only earned ƒ, less what was already asked for, by org", () => {
    const e = addEarned(addEarned({}, 7, "Picasso", 5000), 9, "Other", 2000);
    expect(askable(e, [p(1, 7, 3000, "paid"), p(2, 7, 1000, "declined")], 7)).toBe(2000);
    expect(askable(e, [], 9)).toBe(2000);
    expect(askable(e, [], 11)).toBe(0);
  });
  it("a paid request settles once", () => {
    const mine = [p(1, 7, 3000, "paid"), p(2, 7, 1000, "requested")];
    expect(unsettled(mine, []).map((x) => x.id)).toEqual([1]);
    expect(unsettled(mine, [1])).toEqual([]);
  });
});
