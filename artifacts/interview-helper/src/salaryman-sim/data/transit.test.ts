import { describe, expect, it } from "vitest";
import { CARS, SERVED_FLOORS, carAt, etaSeconds, flightsBetween, mayRideService, nextCar, rideSeconds, stairsPlan } from "./transit";

describe("lifts", () => {
  it("is deterministic and keeps the cars spread out", () => {
    const t = 1_700_000_000_000;
    expect(carAt("E1", t)).toEqual(carAt("E1", t));
    expect(new Set(CARS.map((c) => carAt(c, t).floorId)).size).toBeGreaterThan(1);
  });
  it("reports 0 wait exactly while the doors are open at that floor", () => {
    for (let t = 0; t < 400_000; t += 700) {
      const s = carAt("E2", t);
      if (s.doorsOpen) expect(etaSeconds("E2", s.floorId, t)).toBe(0);
    }
  });
  it("every floor is reached within one full cycle, and the best car beats the worst", () => {
    for (const f of SERVED_FLOORS) {
      for (const car of CARS) expect(etaSeconds(car, f, 12_345)).toBeLessThan(200);
      const best = nextCar(f, 12_345);
      expect(best.wait).toBeLessThanOrEqual(Math.max(...CARS.map((c) => etaSeconds(c, f, 12_345))));
    }
  });
  it("the wait counts down as time passes", () => {
    const f = "05";
    const t = 3_000;
    const w = etaSeconds("E1", f, t);
    if (w > 1) expect(etaSeconds("E1", f, t + 1000)).toBeCloseTo(w - 1, 1);
  });
  it("rides take longer for more floors", () => {
    expect(rideSeconds("01", "07")).toBeGreaterThan(rideSeconds("01", "02"));
  });
  it("anyone may ride the service elevator", () => {
    expect(mayRideService(undefined)).toBe(true);
    expect(mayRideService(new Set(["staff"]))).toBe(true);
  });
});

describe("stairs", () => {
  it("costs a quarter heart a flight and refuses long climbs", () => {
    expect(flightsBetween("02", "04")).toBe(2);
    expect(stairsPlan("02", "04", 20)).toMatchObject({ ok: true, flights: 2, quarters: 2 });
    expect(stairsPlan("01", "07", 20)).toMatchObject({ ok: false, reason: "TAKE THE ELEVATOR" });
  });
  it("refuses when too tired or already there", () => {
    expect(stairsPlan("02", "04", 1)).toMatchObject({ ok: false, reason: "TOO TIRED" });
    expect(stairsPlan("03", "03", 20)).toMatchObject({ ok: false });
  });
});
