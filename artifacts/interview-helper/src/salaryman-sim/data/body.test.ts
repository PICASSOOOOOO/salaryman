import { describe, expect, it } from "vitest";
import { causeOfDeath, conditions, deathDropShare, freshBody, hitBody, parseBody, poisonBody, tickBody } from "./body";

const seq = (...v: number[]) => { let i = 0; return () => v[i++ % v.length]; };

describe("body", () => {
  it("a fresh body is alive and fine", () => {
    const b = freshBody(0);
    expect(causeOfDeath(b)).toBeNull();
    expect(conditions(b, 0)).toEqual([]);
  });
  it("knife wounds bleed until blood loss kills", () => {
    const b = freshBody(0);
    for (let i = 0; i < 4; i++) hitBody(b, 2, "sharp", seq(0.2, 0.99));
    expect(b.bleed).toBeGreaterThan(0);
    expect(conditions(b, 0)).toContain("BLEEDING HEAVILY");
    for (let m = 0; m < 30 && !causeOfDeath(b); m++) tickBody(b, 1);
    expect(causeOfDeath(b)).toBe("BLOOD LOSS");
  });
  it("a fistfight bruises but rarely kills", () => {
    const b = freshBody(0);
    for (let i = 0; i < 8; i++) hitBody(b, 1, "blunt", Math.random);
    expect(causeOfDeath(b)).toBeNull();
  });
  it("blunt blows to the head end in blunt force trauma", () => {
    const b = freshBody(0);
    // 0.25 of total weight lands in the head band
    for (let i = 0; i < 40 && !causeOfDeath(b); i++) hitBody(b, 3, "blunt", seq(0.36, 0.1));
    expect(causeOfDeath(b)).toBe("BLUNT FORCE TRAUMA");
  });
  it("poison wears down the liver and kidneys", () => {
    const b = freshBody(0);
    poisonBody(b, 100);
    for (let m = 0; m < 200 && !causeOfDeath(b); m++) { tickBody(b, 1); if (m % 20 === 0) poisonBody(b, 30); }
    expect(causeOfDeath(b)).toBe("POISONING");
  });
  it("thirst, hunger and sleep show up", () => {
    const b = freshBody(0);
    expect(conditions(b, 7 * 3_600_000, { hour: 1 })).toEqual(expect.arrayContaining(["THIRSTY", "SLEEPY"]));
    expect(conditions(b, 21 * 3_600_000)).toEqual(expect.arrayContaining(["PARCHED", "STARVING"]));
  });
  it("cash dropped on death grows a point per death", () => {
    expect(deathDropShare(0)).toBeCloseTo(0.1);
    expect(deathDropShare(5)).toBeCloseTo(0.15);
  });
  it("parses a saved body safely", () => {
    const b = parseBody({ parts: { head: 40 }, blood: 999 }, 0);
    expect(b.parts.head).toBe(40);
    expect(b.blood).toBe(100);
    expect(b.parts.torso).toBe(100);
  });
});
