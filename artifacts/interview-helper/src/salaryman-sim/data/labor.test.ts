import { describe, expect, it } from "vitest";
import { deadLamps, DETAIL_LAPSE_MS, onDetail, returnAfterMs, swingBonus } from "./labor";
describe("debt servitude", () => {
  it("lapses after an hour without work", () => {
    const d = { since: 0, lastWork: 0, paid: 0 };
    expect(onDetail(d, DETAIL_LAPSE_MS - 1)).toBe(true);
    expect(onDetail(d, DETAIL_LAPSE_MS)).toBe(false);
    expect(onDetail(null, 0)).toBe(false);
  });
  it("a record brings collectors back sooner and readier to swing", () => {
    expect(returnAfterMs(3600, 0)).toBe(3600);
    expect(returnAfterMs(3600, 2)).toBe(1200);
    expect(swingBonus(1)).toBeCloseTo(0.1);
    expect(swingBonus(9)).toBe(0.3);
  });
  it("dead lamps follow neglect, more on detail", () => {
    expect(deadLamps(1, false)).toBe(0);
    expect(deadLamps(0.5, false)).toBe(6);
    expect(deadLamps(1, true)).toBe(4);
  });
  it("a sentence never lapses", () => {
    expect(onDetail({ since: 0, lastWork: 0, paid: 0, sentence: 100 }, DETAIL_LAPSE_MS * 5)).toBe(true);
  });
});
