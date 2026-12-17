import { describe, expect, it } from "vitest";
import { hourlyRent, EVICT_AFTER_DAYS, parseLease, rentableSlots, slotById, startLease, tickLease } from "./lease";

const H = 3600 * 1000;
describe("lease", () => {
  it("only vacant suites are rentable: floor 7 at launch", () => {
    const slots = rentableSlots(null);
    expect(slots.length).toBeGreaterThan(0);
    expect(slots.some((s) => s.floorId === "07")).toBe(true);
    expect(slots.some((s) => s.floorId === "01")).toBe(true);
  });
  it("takes a day's deposit from cash then bank, never into debt", () => {
    const slot = rentableSlots(null)[0];
    const r = startLease(slot.id, 20, 1000, 0);
    expect(r.ok && r.fromCash).toBe(20);
    expect(r.ok && r.fromBank).toBe(slot.rentFiatPerDay - 20);
    expect(startLease(slot.id, 10, 10, 0)).toEqual({ ok: false, reason: "short" });
    expect(startLease("01-06", 9999, 9999, 0)).toEqual({ ok: false, reason: "taken" });
  });
  it("charges hourly after the deposit day and evicts after three days of arrears", () => {
    const slot = rentableSlots(null)[0];
    const r = startLease(slot.id, 1000, 0, 0);
    if (!r.ok) throw new Error("no lease");
    const paid = tickLease(r.lease, 1000, 0, 26 * H);
    expect(paid.fromCash).toBeCloseTo(2 * hourlyRent(slot), 5); // rent follows the market (Dec 17)
    expect(paid.lease?.arrears).toBe(0);
    const broke = tickLease(r.lease, 0, 0, (24 + 24 * EVICT_AFTER_DAYS) * H);
    expect(broke.evicted).toBe(true);
    expect(broke.debtAdded).toBeGreaterThanOrEqual(slot.rentFiatPerDay * EVICT_AFTER_DAYS);
  });
  it("survives junk saves", () => {
    expect(parseLease({ slotId: "nope" })).toBeNull();
    expect(slotById("07-01")?.floorId).toBe("07");
  });
});
