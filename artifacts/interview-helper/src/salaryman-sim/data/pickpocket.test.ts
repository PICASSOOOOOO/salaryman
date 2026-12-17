import { describe, expect, it } from "vitest";
import { carried, fineFor, noticeOdds, takeOf, talkOdds } from "./pickpocket";
describe("picking pockets", () => {
  it("pays little at low skill", () => { expect(takeOf(50, 0)).toBe(10); expect(takeOf(50, 10)).toBe(50); });
  it("people carry ƒ5 to ƒ60, the same each time", () => { const c = carried("life:abc"); expect(c).toBeGreaterThanOrEqual(5); expect(c).toBeLessThanOrEqual(60); expect(carried("life:abc")).toBe(c); });
  it("skill lowers the chance of being felt, never below 10%", () => { expect(noticeOdds(0, 0)).toBe(0.6); expect(noticeOdds(10, 10)).toBe(0.1); });
  it("fines rise with each offense", () => { expect(fineFor(1)).toBe(500); expect(fineFor(2)).toBe(1000); expect(fineFor(3)).toBe(1500); });
  it("talking out is capped", () => { expect(talkOdds(0, 0)).toBeCloseTo(0.15); expect(talkOdds(10, 20)).toBe(0.9); });
});
