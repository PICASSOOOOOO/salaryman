import { describe, expect, it } from "vitest";
import { blinkAmount, buildPortrait, personalityFor, PORTRAITS, PORTRAIT_H, PORTRAIT_W } from "./portraits";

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
  it("people blink on their own rhythm and the lids close and open in steps", () => {
    expect(blinkAmount(-5)).toBe(0);
    expect(blinkAmount(100)).toBe(1);
    expect(blinkAmount(30)).toBeLessThan(1);
    expect(blinkAmount(400)).toBe(0);
    const a = personalityFor("lobby-receptionist", "professional");
    const b = personalityFor("lobby-security-west", "professional");
    expect(a.blinkEveryMs).not.toBe(b.blinkEveryMs);
    expect(personalityFor("x", "nervous").blinkEveryMs).toBeLessThan(personalityFor("x", "mad").blinkEveryMs);
  });
  it("hair moves with time, the mouth moves while talking and the eyes can glance", () => {
    const rows = (t: number, m = {}) => buildPortrait(PORTRAITS.Reception, "professional", 0, { t, sway: 1, ...m }).map((r) => r.map((c) => c.ch).join(""));
    expect(rows(0)).not.toEqual(rows(1.3));
    expect(rows(0, { talk: true, talkPhase: 0.2 })).not.toEqual(rows(0));
    expect(rows(0, { gaze: 1 })).not.toEqual(rows(0, { gaze: -1 }));
  });
  it("blinking changes the eyes only, and the head stays still", () => {
    const a = buildPortrait(PORTRAITS.Reception, "professional", false).map((r) => r.map((c) => c.ch).join(""));
    const b = buildPortrait(PORTRAITS.Reception, "professional", true).map((r) => r.map((c) => c.ch).join(""));
    const diffRows = a.map((row, i) => (row === b[i] ? -1 : i)).filter((i) => i >= 0);
    expect(diffRows).toEqual([13]);
  });
});
