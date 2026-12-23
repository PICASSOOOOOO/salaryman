import { describe, expect, it } from "vitest";
import { catalogItem, suiteRect } from "./build";
import { slotById } from "./lease";
import { PLANS, planPieces, suiteFrame } from "./suite-plans";
import { propHalfWidth } from "../engine/world";
/** The lobby and an upper floor: every layout in every suite, with and without parking. */
const SLOTS = ["01", "05"].flatMap((f) => Array.from({ length: 76 }, (_, i) => `${f}-${String(i + 1).padStart(2, "0")}`)).filter((s) => slotById(s) && suiteRect(s));
describe("every office can be walked", () => {
  it("leaves a way from the door to every desk, machine and seat", () => {
    const bad: string[] = []; let desks = 0;
    for (const s of SLOTS) for (const pl of PLANS) for (const parking of [false, true]) {
      const f = suiteFrame(s)!, r = suiteRect(s)!, ps = planPieces(s, pl.id, { parking });
      const solid = new Set<string>();
      for (const p of ps) { const c = catalogItem(p.type)!; if (!c.solid || /^door/.test(p.type)) continue; const h = propHalfWidth(c.sprite); for (let d = -h; d <= h; d++) solid.add(`${p.x + d},${p.y}`); }
      const st = f.at(f.aisle, 0), seen = new Set([`${st.x},${st.y}`]), q = [st];
      while (q.length) { const c = q.pop()!; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = c.x + a, y = c.y + b, k = `${x},${y}`; if (x < r.x0 || x > r.x1 || y < r.y0 || y > r.y1 || solid.has(k) || seen.has(k)) continue; seen.add(k); q.push({ x, y }); } }
      for (const p of ps) {
        if (/^(wall|door|rug)/.test(p.type)) continue;
        if (/^desk/.test(p.type)) desks++;
        let ok = false; for (let a = -3; a <= 3; a++) for (let b = -1; b <= 1; b++) if (seen.has(`${p.x + a},${p.y + b}`)) ok = true;
        if (!ok) bad.push(`${s} ${pl.id}${parking ? "+P" : ""} ${p.type}`);
      }
    }
    expect(bad.slice(0, 20)).toEqual([]);
    expect(desks).toBeGreaterThan(5000);
  }, 60_000);
});
