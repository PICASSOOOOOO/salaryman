import { describe, expect, it } from "vitest";
import { close, damagesFor, guardWitness, leanOn, scareWitnesses, newCase, sendsLawyer, settlement, verdict, winOdds, type Case } from "./lawsuit";
import { raidThreat } from "./raids";

const bench = { brains: 0, suits: 0 };
const at = 1_800_000_000_000;
describe("SHADOW COURT", () => {
  it("the suits send lawyers and nothing else, a gang never does", () => {
    for (let h = 0; h < 50; h++) { expect(sendsLawyer("suits", "k", h)).toBe(true); expect(sendsLawyer("gang", "k", h)).toBe(false); }
    expect(raidThreat({ yakuza: 0, citizens: 0, suits: -70, tier: "NOBODY", offenses: 0 })?.by).toBe("suits");
  });
  it("a case stands on named witnesses, and fewer of them helps the one accused", () => {
    const c = newCase("defendant", "rival", 5000, "01-66", at);
    expect(c.witnesses.length).toBeGreaterThan(0);
    expect(new Set(c.witnesses.map((w) => w.id)).size).toBe(c.witnesses.length);
    const alone: Case = { ...c, witnesses: [] };
    expect(winOdds(alone, bench)).toBeGreaterThan(winOdds(c, bench));
    // a dead witness says nothing
    expect(winOdds(c, { ...bench, dead: new Set(c.witnesses.map((w) => w.id)) })).toBe(winOdds(alone, bench));
    const mine = newCase("plaintiff", "gang", 5000, "01-66", at);
    expect(winOdds(mine, bench)).toBeGreaterThan(winOdds({ ...mine, witnesses: [] }, bench));
  });
  it("counsel and brains raise the odds, being caught lowers them, and nothing is certain", () => {
    const c = newCase("defendant", "rival", 5000, "01-66", at);
    expect(winOdds({ ...c, counsel: 2 }, bench)).toBeGreaterThan(winOdds({ ...c, counsel: 1 }, bench));
    expect(winOdds(c, { brains: 8, suits: 0 })).toBeGreaterThan(winOdds(c, bench));
    expect(winOdds({ ...c, tampered: true }, bench)).toBeLessThan(winOdds(c, bench));
    expect(winOdds({ ...c, witnesses: [], counsel: 2 }, { brains: 10, suits: 100 })).toBeLessThanOrEqual(0.95);
  });
  it("the verdict never re-rolls, and cases come out about as often as the odds say", () => {
    let won = 0, odds = 0;
    for (let i = 0; i < 600; i++) { const c = newCase("defendant", "rival", 5000, `s${i}`, at + i * 7000); expect(verdict(c, bench)).toBe(verdict(c, bench)); if (verdict(c, bench) === "won") won++; odds += winOdds(c, bench); }
    expect(Math.abs(won - odds)).toBeLessThan(60);
  });
  it("leaning on a witness mostly works and sometimes backfires", () => {
    let bought = 0, caught = 0;
    for (let i = 0; i < 300; i++) { const c = newCase("defendant", "rival", 5000, `l${i}`, at + i * 7000); const n = leanOn(c, c.witnesses[0].id); if (n.tampered) caught++; else if (n.witnesses[0].state === "bought") bought++; }
    expect(bought + caught).toBe(300);
    expect(caught).toBeGreaterThan(50); expect(caught).toBeLessThan(130);
  });
  it("settling costs less than losing, and closing keeps the record", () => {
    const c = newCase("defendant", "suits", damagesFor(1e9), "x", at);
    expect(c.damages).toBe(25_000);
    expect(settlement(c)).toBeLessThan(c.damages);
    const done = close({ open: c, past: [], claim: null }, "settled", at + 1);
    expect(done.open).toBeNull(); expect(done.past[0].outcome).toBe("settled");
  });
  it("they scare off witnesses nobody guards, never the guarded ones, and lawyers gain from time", () => {
    let scared = 0, total = 0;
    for (let k = 0; k < 60; k++) {
      const c = newCase("plaintiff", "rival", 5000, `s${k}`, at + k * 1000);
      const end = c.hearingAt - 1;
      expect(scareWitnesses(c, c.filedAt).scared).toEqual([]);
      total += c.witnesses.length; scared += scareWitnesses(c, end).scared.length;
      const safe = c.witnesses.reduce((x, w) => guardWitness(x, w.id), c);
      expect(scareWitnesses(safe, end).scared).toEqual([]);
      const s = scareWitnesses(c, end); if (s.scared.length) expect(winOdds(s.c, bench)).toBeLessThan(winOdds(c, bench));
    }
    expect(scared / total).toBeGreaterThan(0.3); expect(scared / total).toBeLessThan(0.7);
    const c: Case = { ...newCase("plaintiff", "rival", 5000, "p", at), counsel: 1 };
    expect(winOdds(c, { ...bench, now: c.hearingAt })).toBeCloseTo(winOdds(c, { ...bench, now: c.filedAt }) + 0.1);
  });
});
