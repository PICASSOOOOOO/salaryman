import { describe, expect, it } from "vitest";
import { STANDING_EVENTS, labelOf, protectionFee, shift, startStanding, yakuzaTarget } from "./standing";
describe("faction standing", () => {
  it("starts from where you come from", () => {
    expect(startStanding({ body: "replicant", faction: "outlander" } as never)).toEqual({ yakuza: 10, suits: -10, citizens: -10, replicants: 30 });
  });
  it("moves with what you do and labels it", () => {
    let s = startStanding({ body: "man", faction: "citizen" } as never);
    s = shift(s, STANDING_EVENTS.refusedYakuza);
    expect(labelOf(s.yakuza)).toBe("WARY");
    expect(labelOf(80)).toBe("ALLY");
    expect(labelOf(-60)).toBe("ENEMY");
  });
  it("targets the connected and the criminal", () => {
    const s = startStanding({ body: "man", faction: "citizen" } as never);
    expect(yakuzaTarget(0, false, s)).toBe(false);
    expect(yakuzaTarget(1, false, s)).toBe(true);
    expect(yakuzaTarget(0, true, { ...s, yakuza: 70 })).toBe(false);
    expect(protectionFee(100, 100)).toBe(100);
  });
});
