import { describe, expect, it } from "vitest";
import { moodFor, voiceFor } from "./murmur";

describe("murmur voices", () => {
  it("keeps the lobby voices from the lab and gives everyone else a stable voice", () => {
    expect(voiceFor("lobby-receptionist").pitch).toBe(290);
    expect(voiceFor("lobby-security-west").wave).toBe("sawtooth");
    expect(voiceFor("someone-new")).toEqual(voiceFor("someone-new"));
    const v = voiceFor("someone-new");
    expect(v.pitch).toBeGreaterThanOrEqual(100);
    expect(v.pitch).toBeLessThan(360);
  });
  it("maps dialogue moods to murmur moods", () => {
    expect(moodFor("mad")).toBe("angry");
    expect(moodFor("sad")).toBe("tired");
    expect(moodFor("happy")).toBe("happy");
    expect(moodFor("nope")).toBeUndefined();
  });
});
