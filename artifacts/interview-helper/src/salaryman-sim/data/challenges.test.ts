import { describe, expect, it } from "vitest";
import { challengeFor, checkAnswer, needsChallenge } from "./challenges";
describe("terminal challenges", () => {
  it("every difficulty has a checkable answer, and the same seed asks the same question", () => {
    for (const d of [1, 2, 3] as const) {
      const c = challengeFor(1234, d);
      expect(checkAnswer(c, c.answer.toUpperCase())).toBe(true);
      expect(checkAnswer(c, "nope")).toBe(false);
      expect(challengeFor(1234, d).prompt).toEqual(c.prompt);
    }
  });
  it("only the hardest jobs ask", () => { expect(needsChallenge(60)).toBe(false); expect(needsChallenge(180)).toBe(true); });
});
