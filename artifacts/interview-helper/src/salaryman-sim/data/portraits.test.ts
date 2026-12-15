import { describe, expect, it } from "vitest";
import { buildPortrait, PORTRAITS, PORTRAIT_H, PORTRAIT_W } from "./portraits";

describe("portraits", () => {
  it("builds every character in every expression at a fixed size", () => {
    for (const spec of Object.values(PORTRAITS)) {
      for (const e of ["professional", "happy", "sad", "mad", "nervous", "surprised"] as const) {
        const g = buildPortrait(spec, e, false);
        expect(g.length).toBe(PORTRAIT_H);
        expect(g.every((r) => r.length === PORTRAIT_W)).toBe(true);
      }
    }
  });
  it("blinking changes the eyes only, and the head stays still", () => {
    const a = buildPortrait(PORTRAITS.Reception, "professional", false).map((r) => r.map((c) => c.ch).join(""));
    const b = buildPortrait(PORTRAITS.Reception, "professional", true).map((r) => r.map((c) => c.ch).join(""));
    const diffRows = a.map((row, i) => (row === b[i] ? -1 : i)).filter((i) => i >= 0);
    expect(diffRows).toEqual([13]);
  });
});
