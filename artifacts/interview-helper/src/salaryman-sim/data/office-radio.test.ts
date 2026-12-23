import { describe, expect, it } from "vitest";
import { insideRect, suiteRect, type Piece } from "./build";
import { slotById } from "./lease";
import { dial, execRoom, heard, settleRadio } from "./office-radio";
import { PLANS, planPieces } from "./suite-plans";
const SLOTS = ["01", "05"].flatMap((f) => Array.from({ length: 76 }, (_, i) => `${f}-${String(i + 1).padStart(2, "0")}`)).filter((s) => slotById(s) && suiteRect(s));
describe("the office radio", () => {
  it("stands in the owner's room of every layout that has one, one to an office", () => {
    const bad: string[] = []; let rooms = 0;
    for (const s of SLOTS) for (const pl of PLANS) {
      const ps = planPieces(s, pl.id), rs = ps.filter((p) => p.type === "radio"), room = execRoom(s, ps);
      if (pl.id === "bare") { expect(rs.length).toBe(0); continue; }
      if (room) { rooms++; if (rs.length !== 1 || !insideRect(room, rs[0].x, rs[0].y)) bad.push(`${s} ${pl.id} ${rs.length}`); } else if (rs.length > 1) bad.push(`${s} ${pl.id} ${rs.length}`);
    }
    expect(bad).toEqual([]); expect(rooms).toBeGreaterThan(50);
  }, 60_000);
  it("moves an old office's radio in, and sends spares to B1", () => {
    const s = SLOTS.find((x) => execRoom(x, planPieces(x, "hq")))!;
    const ps = planPieces(s, "hq").filter((p) => p.type !== "radio").map((p, i) => ({ ...p, id: `built-${i + 1}` })) as Piece[];
    const r = suiteRect(s)!;
    const old = [...ps, { id: "built-900", type: "radio", x: r.x0, y: r.y0 }, { id: "built-901", type: "radio", x: r.x1, y: r.y0 }] as Piece[];
    const n = settleRadio(s, old, () => "x"), mine = n.built.filter((p) => p.type === "radio");
    expect([mine.length, n.toB1.length, mine[0].id]).toEqual([1, 1, "built-900"]);
    expect(insideRect(execRoom(s, n.built)!, mine[0].x, mine[0].y)).toBe(true);
    expect(settleRadio(s, n.built, () => "x").changed).toBe(false);
    expect(settleRadio(s, ps, () => "built-999").built.at(-1)!.id).toBe("built-999");
  });
  it("finds the owner's room of a small office, plated or built before plates", () => {
    const ps = planPieces("01-66", "executive"), room = execRoom("01-66", ps)!;
    const desk = ps.filter((p) => /^desk/.test(p.type));
    expect(desk.some((d) => insideRect(room, d.x, d.y))).toBe(true);
    expect(execRoom("01-66", ps.map(({ plate: _p, ...p }) => p))).toEqual(room);
    for (const s of SLOTS) if (planPieces(s, "hq").some((p) => p.plate && p.plate !== "PARKING")) expect(execRoom(s, planPieces(s, "hq"))).not.toBeNull();
  }, 60_000);
  it("keeps offices quiet until their own radio is on", () => {
    const hall = { x: 0, y: 0, slot: null, room: -1 }, mine = { x: 0, y: 0, slot: "01-66", room: 2 }, me = { slot: "01-66", room: 2 };
    expect(heard(hall, me, true, {})).toBeNull();
    expect(heard(mine, me, true, {})).toBeNull();
    expect(heard(mine, me, false, { "01-66": true })).toEqual({ factor: 1, muffle: 0 });
    expect(heard(mine, { slot: "01-66", room: 0 }, false, { "01-66": true })!.factor).toBeLessThan(0.5);
    expect(heard(hall, { slot: null, room: -1 }, true, {})).toEqual({ factor: 1, muffle: 0 });
  });
  it("turns the dial both ways and round", () => {
    const a = dial({ kind: "station", stationId: "shadow" }, 1);
    expect(dial(a, -1)).toEqual({ kind: "station", stationId: "shadow" });
    expect(dial(dial({ kind: "station", stationId: "shadow" }, -1), 1)).toEqual({ kind: "station", stationId: "shadow" });
  });
});
