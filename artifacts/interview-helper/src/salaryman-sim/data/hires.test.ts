import { describe, expect, it } from "vitest";
import { ROSTER } from "./roster";
import { askingWage, asksFavor, favorFor, isOutOfWork, wageFor, deskShiftAt, hireOnShift, openDeskShift, hourlyWage, type Hire } from "./hires";


describe("reputation and favors", () => {
  const worker = ROSTER.find((n) => !isOutOfWork(n))!;
  it("friends work for free, warm acquaintances for less", () => {
    expect(wageFor(worker, 60)).toBe(0);
    expect(wageFor(worker, 30)).toBeLessThan(askingWage(worker));
    expect(wageFor(worker, 0)).toBe(askingWage(worker));
    expect(wageFor(worker, 0, "POWERFUL")).toBe(0);
  });
  it("a favor is something from a lobby counter, and the stubborn never ask one", () => {
    expect(favorFor(worker, 0.3).length).toBeGreaterThan(3);
    expect(asksFavor({ ...worker, personality: { ...worker.personality, traits: ["stubborn"] } }, 0.1)).toBe(false);
  });
});

describe("front desk in three legs", () => {
  const r = (shift: 0 | 1 | 2): Hire => ({ rosterId: `r${shift}`, name: "X", role: "RECEPTIONIST", wage: 160, slotId: "01-10", hiredAt: 0, paidThrough: 0, shift });
  it("covers all 24 hours with exactly one receptionist", () => {
    const desk = [r(0), r(1), r(2)];
    for (let h = 0; h < 24; h++) expect(desk.filter((x) => hireOnShift(x, h)).length).toBe(1);
    expect(deskShiftAt(5)).toBe(2); expect(deskShiftAt(6)).toBe(0); expect(deskShiftAt(22)).toBe(2);
  });
  it("finds the open leg and pays by an 8-hour shift", () => {
    expect(openDeskShift([r(0), r(2)], "01-10")).toBe(1);
    expect(openDeskShift([r(0), r(1), r(2)], "01-10")).toBeNull();
    expect(hourlyWage(r(0))).toBe(20);
  });
});
