import { describe, expect, it } from "vitest";
import { ROSTER } from "./roster";
import { askingWage, asksFavor, favorFor, isOutOfWork, wageFor } from "./hires";


describe("reputation and favors", () => {
  const worker = ROSTER.find((n) => !isOutOfWork(n))!;
  it("friends work for free, warm acquaintances for less", () => {
    expect(wageFor(worker, 60)).toBe(0);
    expect(wageFor(worker, 30)).toBeLessThan(askingWage(worker));
    expect(wageFor(worker, 0)).toBe(askingWage(worker));
    expect(wageFor(worker, 0, "POWERFUL")).toBe(0);
  });
  it("a favor is something from a lobby counter, and the stubborn never ask one", () => {
    expect(favorFor(worker, 0.3).length).toBeGreaterThan(3);
    expect(asksFavor({ ...worker, personality: { ...worker.personality, traits: ["stubborn"] } }, 0.1)).toBe(false);
  });
});
