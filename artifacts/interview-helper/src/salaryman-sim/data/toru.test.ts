import { describe, expect, it } from "vitest";
import { DANCES, toruDance, whereToru } from "./toru";
import { dialogueNode } from "./dialogues";
describe("Toru Utsumi", () => {
  it("sleeps in the morning, dances in the lobby, and rarely guests", () => {
    expect(whereToru(3)).toBe("apartment");
    expect(whereToru(10)).toBe("pablo-corp");
    expect(whereToru(13)).toBe("lobby");
    const guest = Array.from({ length: 365 }, (_, d) => [18, 19, 20, 21].filter((h) => whereToru(h, d) === "guest").length).reduce((a, b) => a + b, 0);
    expect(guest).toBeGreaterThan(0);
    expect(guest).toBeLessThan(365 * 4 * 0.2);
  });
  it("rotates signature dances and has dialogue with tip and dance actions", () => {
    expect(new Set([0, 15000, 30000].map(toruDance)).size).toBe(DANCES.length);
    const n = dialogueNode("dancer", "start");
    expect(n.replies.some((r) => r.action === "tip")).toBe(true);
    expect(n.replies.some((r) => r.action === "dance")).toBe(true);
  });
});
