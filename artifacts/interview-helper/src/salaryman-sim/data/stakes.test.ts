import { describe, expect, it } from "vitest";
import { STAKE_CAP, addStake, stakeStanding, stakesPerHour } from "./stakes";
describe("stakes", () => {
  it("pays a share an hour and caps per business", () => {
    let s = addStake({}, "Cafe", 10_000);
    expect(stakesPerHour(s)).toBe(20);
    s = addStake(s, "Cafe", 100_000);
    expect(s.Cafe).toBe(STAKE_CAP);
    expect(stakeStanding(10_000)).toBe(20);
  });
});
