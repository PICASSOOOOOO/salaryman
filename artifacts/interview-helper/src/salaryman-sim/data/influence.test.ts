import { describe, expect, it } from "vitest";
import { influenceOf } from "./influence";

const base = { netWorth: 600, credit: 650, level: 1, holdsSuite: false, ownsSuite: false, stakes: 0, standing: {}, warm: 0, close: 0, record: 0 };
describe("influence", () => {
  it("starts low for a newcomer and grows with everything", () => {
    const fresh = influenceOf(base);
    expect(fresh.tier).toBe("NOBODY");
    const built = influenceOf({ ...base, netWorth: 500_000, credit: 780, level: 12, ownsSuite: true, holdsSuite: true, title: "OWNER", stakes: 50_000, standing: { citizens: 60, suits: 40 }, warm: 10, close: 4 });
    expect(built.score).toBeGreaterThan(fresh.score + 300);
  });
  it("a record costs you and never goes below zero", () => {
    expect(influenceOf({ ...base, record: 3 }).score).toBeLessThan(influenceOf(base).score + 1);
    expect(influenceOf({ ...base, netWorth: -5000, record: 10 }).score).toBe(0);
  });
});
