import { describe, expect, it } from "vitest";
import { PLATE } from "./tower-floors";
import { insideRect, parsePieces, placePiece, pieceToProp, refundFiat, suiteRect } from "./build";

describe("building out a suite", () => {
  it("suites sit inside the plate and do not overlap", () => {
    const rects = Array.from({ length: 8 }, (_, i) => suiteRect(`03-0${i + 1}`)!);
    for (const r of rects) { expect(r.x0).toBeGreaterThan(0); expect(r.x1).toBeLessThan(PLATE.width); expect(r.y1).toBeLessThan(PLATE.height); }
    expect(insideRect(rects[0], rects[0].x0, rects[0].y0)).toBe(true);
    expect(insideRect(rects[0], rects[1].x0, rects[1].y0)).toBe(false);
    expect(suiteRect("bad")).toBeNull();
  });
  it("places inside your suite, charges cash then bank, and refuses outside, taken or short", () => {
    const r = suiteRect("07-01")!;
    const ok = placePiece("07-01", "desk", r.x0 + 5, r.y0 + 5, [], false, 1000, 1000);
    expect(ok.ok && ok.fromCash).toBe(1000);
    expect(ok.ok && ok.fromBank).toBe(215);
    expect(placePiece("07-01", "desk", 1, 1, [], false, 999, 999)).toEqual({ ok: false, reason: "outside" });
    expect(placePiece("07-01", "desk", r.x0, r.y0, [], true, 999, 999)).toEqual({ ok: false, reason: "taken" });
    expect(placePiece("07-01", "desk", r.x0, r.y0, [], false, 10, 10)).toEqual({ ok: false, reason: "short" });
    if (ok.ok) expect(placePiece("07-01", "plant", ok.piece.x, ok.piece.y, [ok.piece], false, 999, 0)).toEqual({ ok: false, reason: "taken" });
  });
  it("turns pieces into props, refunds half, and parses saves defensively", () => {
    expect(pieceToProp({ id: "built-1", type: "door", x: 5, y: 5 })?.interaction).toBe("door");
    expect(refundFiat("desk")).toBe(607);
    expect(parsePieces([{ id: "built-1", type: "desk", x: 4, y: 5 }, { id: 3 }, { id: "x", type: "bomb", x: 1, y: 1 }, null])).toHaveLength(1);
    expect(parsePieces("junk")).toEqual([]);
  });
});
