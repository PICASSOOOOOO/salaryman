import { describe, it, expect } from "vitest";
import { voiceFor } from "./npc-voices";
describe("npc voices", () => {
  it("major NPCs and office staff get a fixed voice, others murmur", () => {
    expect(voiceFor("Reception")).toMatch(/^[A-Za-z0-9]{16,}$/);
    expect(voiceFor("sec-abc-0-0")).toBe(voiceFor("sec-abc-0-0"));
    expect(voiceFor("some-roster-id")).toBeNull();
  });
});
