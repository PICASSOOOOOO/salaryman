import { describe, expect, it } from "vitest";
import { ridersFor } from "./elevator-riders";

describe("elevator riders", () => {
  it("never overfills the cabin and never lists anyone twice", () => {
    for (let h = 0; h < 24; h += 1) {
      const r = ridersFor("01", "11", new Date(2026, 11, 17, h, 55));
      expect(r.length).toBeLessThanOrEqual(11);
      expect(new Set(r.map((x) => x.id)).size).toBe(r.length);
    }
  });
  it("fills up around a shift change and holds still within a minute", () => {
    const at = new Date(2026, 11, 17, 7, 45);
    expect(ridersFor("01", "11", at).length).toBeGreaterThan(0);
    expect(ridersFor("01", "11", at)).toEqual(ridersFor("01", "11", new Date(2026, 11, 17, 7, 45, 40)));
  });
});
