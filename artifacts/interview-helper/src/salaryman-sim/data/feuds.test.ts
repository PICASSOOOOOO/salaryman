import { describe, expect, it } from "vitest";
import { FEUD_START, feudsNow, lookouts, stepFeuds, type FeudState } from "./feuds";
import { ROSTER } from "./roster";

const fresh = (): FeudState => ({ dead: new Map(), grudges: new Map(), closed: new Map(), log: [] });
describe("NPCs against NPCs", () => {
  it("is the same history for everyone", () => {
    const a = fresh(), b = fresh();
    for (let d = FEUD_START; d < FEUD_START + 60; d++) { stepFeuds(a, d); stepFeuds(b, d); }
    expect(a.log).toEqual(b.log);
  });
  it("feuds happen, escalate, and stay rare", () => {
    const s = fresh();
    for (let d = FEUD_START; d < FEUD_START + 90; d++) stepFeuds(s, d);
    expect(s.log.length).toBeGreaterThan(20);
    expect(s.log.length).toBeLessThan(400);
    expect(s.log.some((i) => i.story.includes("Payback"))).toBe(true);
    expect(s.dead.size).toBeLessThan(ROSTER.length * 0.1);
  });
  it("a killed boss's shop shuts for a day and passes to the next in line", () => {
    const s = fresh();
    for (let d = FEUD_START; d < FEUD_START + 365; d++) stepFeuds(s, d);
    for (const c of s.closed.values()) if (c.newOwner) { expect(c.successor).toBeTruthy(); }
  });
  it("crew and family look out for people", () => {
    expect(Math.max(...ROSTER.slice(0, 40).map((n) => lookouts(n)))).toBeGreaterThan(0);
  });
  it("runs up to now", () => {
    const s = feudsNow(new Date(Date.UTC(2027, 1, 1, 12)), (t) => Math.floor((t - Date.UTC(2026, 0, 1)) / 86400000));
    expect(s.log.length).toBeGreaterThan(0);
  });
});
