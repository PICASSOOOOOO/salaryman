import { describe, expect, it } from "vitest";
import { hearingBeats, rulingBeats, statements } from "./hearing";
import { damagesDue, newCase, verdict, winOdds, type Case } from "./lawsuit";
const b = { brains: 3, suits: 0 }, me = { portrait: "Player-man", name: "YOU" }, at = 1_800_000_000_000;
describe("the hearing", () => {
  it("gives every witness their moment and ends the scale where the odds are", () => {
    for (let i = 0; i < 60; i++) for (const side of ["defendant", "plaintiff"] as const) {
      const c = newCase(side, i % 2 ? "rival" : "family", 6000, `h${i}`, at + i * 9000), beats = hearingBeats(c, b, me);
      expect(beats.filter((x) => x.who === "witness")).toHaveLength(c.witnesses.length);
      expect(beats[beats.length - 1].scale).toBeCloseTo(winOdds(c, b), 6);
      for (const x of beats) expect(x.text.length).toBeGreaterThan(0);
    }
  });
  it("shows who isn't talking", () => {
    const c0 = newCase("plaintiff", "gang", 6000, "w", at), w = c0.witnesses[0];
    const c: Case = { ...c0, witnesses: [{ ...w, state: "scared" }] };
    expect(hearingBeats(c, b, me).find((x) => x.who === "witness")?.empty).toBe(true);
    expect(hearingBeats({ ...c, witnesses: [w] }, { ...b, dead: new Set([w.id]) }, me).some((x) => /is dead/.test(x.text))).toBe(true);
  });
  it("the ruling is the verdict, whatever you say, and never changes on a replay", () => {
    let helped = 0, hurt = 0;
    for (let i = 0; i < 200; i++) {
      const c = newCase("defendant", "rival", 6000, `r${i}`, at + i * 9000);
      for (const s of statements(c, b)) { const d = { ...c, said: s.id }, r = rulingBeats(d, b); expect(r.won).toBe(verdict(d, b) === "won"); expect(rulingBeats(d, b)).toEqual(r); }
      const d = winOdds({ ...c, said: "challenge" }, b) - winOdds(c, b); if (d > 0) helped++; else if (d < 0) hurt++;
    }
    expect(helped).toBeGreaterThan(70); expect(hurt).toBeGreaterThan(50);
  });
  it("asking for less changes the money", () => {
    const c = newCase("defendant", "rival", 6000, "m", at), p = newCase("plaintiff", "rival", 6000, "m", at);
    expect(damagesDue({ ...c, said: "modest" })).toBe(3000); expect(damagesDue({ ...p, said: "modest" })).toBe(3600); expect(damagesDue(c)).toBe(6000);
  });
});
