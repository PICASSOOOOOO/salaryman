import { describe, expect, it } from "vitest";
import { VOICE_RANGE, voiceGain } from "./voice";
describe("voice nearby", () => {
  it("is full up close and fades to silence at the edge of range", () => {
    expect(voiceGain(1)).toBe(1);
    expect(voiceGain(10)).toBeGreaterThan(0);
    expect(voiceGain(10)).toBeLessThan(1);
    expect(voiceGain(VOICE_RANGE)).toBe(0);
    expect(voiceGain(40)).toBe(0);
  });
});
