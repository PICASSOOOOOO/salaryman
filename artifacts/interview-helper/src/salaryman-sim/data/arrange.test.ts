import { describe, expect, it } from "vitest";
import type { Piece } from "./build";
import { cantStand, footprint, pieceAt, sealedOff, switchTo, turned } from "./arrange";
import { planPieces, suiteFrame } from "./suite-plans";
const S = "01-66", f = suiteFrame(S)!, at = (u: number, v: number) => f.at(u, v);
const P = (id: string, type: Piece["type"], u: number, v: number, face?: Piece["face"]): Piece => ({ id, type, ...at(u, v), ...(face ? { face } : {}) });
describe("ARRANGE", () => {
  it("lets a piece stand anywhere free, never outside, on another piece or on the doormat", () => {
    const u = f.aisle > f.U / 2 ? 3 : f.U - 4, d = P("built-1", "plant", u, 4);
    expect(cantStand(S, [d], { ...d, ...at(u, 6) })).toBeNull();
    expect(cantStand(S, [d], P("built-2", "lamp", u, 4))).toBe("taken");
    expect(cantStand(S, [d], P("built-2", "rug", u, 4))).toBeNull();
    expect(cantStand(S, [], P("built-2", "plant", f.aisle, 0))).toBe("door");
    expect(cantStand(S, [], { id: "x", type: "plant", x: -5, y: -5 })).toBe("outside");
  });
  it("turns: a sofa's three tiles turn with it, a wall swaps direction, four turns come home", () => {
    const s: Piece = { id: "built-1", type: "sofa", x: 50, y: 150 };
    expect(footprint(s).map((t) => t.x)).toEqual([49, 50, 51]);
    expect(footprint({ ...s, face: "e" }).map((t) => t.y)).toEqual([149, 150, 151]);
    expect(turned({ ...s, type: "wall" }).type).toBe("wallv");
    expect(turned(turned(turned(turned(s)))).face).toBe("n");
    expect(pieceAt([{ ...s, id: "r", type: "rug" }, s], 51, 150)?.id).toBe("built-1");
  });
  it("switches arrangements without making or losing a piece", () => {
    const a = planPieces(S, "reception", {}).map((p, i): Piece => ({ id: `built-${i + 1}`, ...p }));
    const moved = a.map((p, i) => (i % 3 === 0 ? { ...p, x: p.x + 1 } : p)).slice(5);
    const count = (b: readonly Piece[], w: Record<string, number | undefined>) => { const c: Record<string, number> = {}; for (const p of b) c[p.type] = (c[p.type] ?? 0) + 1; for (const [t, n] of Object.entries(w)) if (n) c[t] = (c[t] ?? 0) + n; return c; };
    const one = switchTo(moved, a, { plant: 2 }), two = switchTo(a, one.built, one.warehouse);
    expect(one.missing).toEqual([]); expect(two.missing).toEqual([]);
    expect(count(one.built, one.warehouse)).toEqual(count(a, { plant: 2 }));
    expect(count(two.built, two.warehouse)).toEqual(count(a, { plant: 2 }));
    expect(new Set(two.built.map((p) => p.id)).size).toBe(two.built.length);
    expect(two.built.map((p) => `${p.type}${p.x},${p.y}`).sort()).toEqual(a.map((p) => `${p.type}${p.x},${p.y}`).sort());
  });
  it("leaves out what you no longer own, and lets a desk with a terminal stand in for a bare desk", () => {
    const want: Piece[] = [P("built-1", "desk", 4, 4), P("built-2", "tv", 5, 6)];
    const r = switchTo(want, [P("built-9", "deskterm", 7, 7)], {});
    expect(r.missing).toEqual(["tv"]); expect(r.built).toEqual([{ ...want[0], id: "built-9", type: "deskterm" }]);
  });
  it("points out what nobody can reach", () => {
    const box: Piece[] = []; let n = 0;
    for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) if (a || b) box.push(P(`built-${++n}`, "wall", 6 + a, 6 + b));
    const p = P("built-50", "plant", 6, 6);
    expect(sealedOff(S, [...box, p]).map((x) => x.id)).toEqual(["built-50"]);
    expect(sealedOff(S, [p])).toEqual([]);
  });
});
