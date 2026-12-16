import { describe, expect, it } from "vitest";
import { ROSTER } from "./roster";
import { headcount, onDuty, startWorkforce, stepDay } from "./workforce";

function run(days: number) { const w = startWorkforce(); for (let d = 0; d < days; d++) stepDay(w, d); return w; }

describe("workforce", () => {
  it("logs every change with a story, over a year", () => {
    const w = run(365);
    expect(w.log.length).toBeGreaterThan(300);
    for (const c of ["sickness", "quirk", "violence", "adventure", "death"]) expect(w.log.some((e) => e.cause === c), c).toBe(true);
    for (const e of w.log) expect(e.story.length).toBeGreaterThan(20);
  });
  it("keeps the tower running: replacements are hired, so headcount stays near the original", () => {
    const w = run(365);
    expect(headcount(w)).toBeGreaterThan(ROSTER.length * 0.9);
    expect(headcount(w)).toBeLessThanOrEqual(ROSTER.length + 5);
    expect(w.hires).toBeGreaterThan(0);
    const gone = w.log.filter((e) => e.cause !== "sickness");
    expect(gone.filter((e) => e.replacementId).length).toBeGreaterThan(gone.length * 0.8);
  });
  it("is the same every time, and sick people come back", () => {
    expect(run(60).log.map((e) => e.story)).toEqual(run(60).log.map((e) => e.story));
    const w = run(120);
    const sick = w.log.find((e) => e.cause === "sickness" && e.returnsOn! < 100)!;
    expect(onDuty(w, sick.npcId)).toBe(true);
  });
  it("hires new people who have faces, quirks and stories", () => {
    const w = run(200);
    const hired = [...w.people.values()].find((n) => n.id.includes("hire-"))!;
    expect(hired.backstory.length).toBeGreaterThan(40);
    expect(hired.personality.traits).toHaveLength(3);
  });
});
