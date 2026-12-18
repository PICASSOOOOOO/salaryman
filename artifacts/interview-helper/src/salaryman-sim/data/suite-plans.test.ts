import { describe, it, expect } from "vitest";
import { planPieces, PLANS, planQuote, suiteFrame, piecesDue } from "./suite-plans";
import { suiteRect, insideRect } from "./build";
describe("suite plans", () => {
  for (const slot of ["01-03", "03-01", "03-20", "05-40", "02-70"]) for (const p of PLANS) it(`${slot} ${p.id}`, () => {
    const f = suiteFrame(slot); if (!f) return;
    const r = suiteRect(slot)!; const ps = planPieces(slot, p.id);
    for (const q of ps) expect(insideRect(r, q.x, q.y)).toBe(true);
    expect(new Set(ps.map((q) => `${q.x},${q.y}`)).size).toBe(ps.length);
    if (p.id !== "bare") expect(ps.length).toBeGreaterThan(3);
    const qq = planQuote(slot, p.id, {}); expect(qq.hours).toBeGreaterThanOrEqual(1); expect(qq.hours).toBeLessThanOrEqual(6);
  });
  it("due", () => { expect(piecesDue({ slotId: "", planId: "lounge", startedAt: 0, endsAt: 100, pieces: [{type:"desk",x:0,y:0},{type:"desk",x:1,y:0}], done: 0 }, 50)).toBe(1); });
});
