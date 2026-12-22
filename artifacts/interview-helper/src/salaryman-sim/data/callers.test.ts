import { describe, expect, it } from "vitest";
import { callerAt, deskAlone, deskSpots, visitResult, type Caller } from "./callers";
const all = Array.from({ length: 3000 }, (_, h) => callerAt("01-66", h, 12));
const some = all.filter((c): c is Caller => !!c);
describe("callers at your office", () => {
  it("come only in business hours, about two hours in five, the same every time", () => {
    expect(callerAt("01-66", 5, 3)).toBeNull(); expect(callerAt("01-66", 5, 18)).toBeNull();
    expect(some.length / all.length).toBeGreaterThan(0.33); expect(some.length / all.length).toBeLessThan(0.47);
    expect(callerAt("01-66", 77, 12)).toEqual(callerAt("01-66", 77, 12));
  });
  it("are mostly clients, and a spy sounds like one", () => {
    const n = (k: string) => some.filter((c) => c.kind === k).length;
    expect(n("client")).toBeGreaterThan(n("sales")); expect(n("spy")).toBeGreaterThan(100);
    const lines = new Set(some.filter((c) => c.kind === "client").map((c) => c.says));
    expect(some.filter((c) => c.kind === "spy").every((c) => lines.has(c.says))).toBe(true);
  });
  it("a trained desk catches more spies; an empty desk catches none", () => {
    const spies = some.filter((c) => c.kind === "spy");
    const caught = (s: number | null) => spies.filter((c) => deskSpots(c, s)).length;
    expect(caught(null)).toBe(0); expect(caught(100)).toBeGreaterThan(caught(15) * 2);
    expect(some.filter((c) => c.kind !== "spy").some((c) => deskSpots(c, 100))).toBe(false);
  });
  it("clients pay, spies cost, and the desk alone books at half", () => {
    const c = some.find((x) => x.kind === "client")!, s = some.find((x) => x.kind === "spy")!;
    expect(visitResult(c)).toBeGreaterThan(0); expect(visitResult(s)).toBeLessThan(0);
    expect(deskAlone(c, 50).delta).toBe(Math.round(c.fee / 2)); expect(deskAlone(c, null).delta).toBe(0);
  });
});
