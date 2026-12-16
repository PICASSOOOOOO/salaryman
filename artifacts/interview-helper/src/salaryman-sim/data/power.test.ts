import { describe, expect, it } from "vitest";
import { elevatorsRun, floorDark, powerAt } from "./power";

describe("tower power", () => {
  const floors = ["01", "02", "03"];
  it("is steady most of the time, and the same for everyone at the same moment", () => {
    let ok = 0;
    for (let h = 0; h < 500; h++) if (powerAt(h * 3600e3 + 1000, floors).gridUp) ok++;
    expect(ok).toBeGreaterThan(450);
    expect(powerAt(123456789, floors)).toEqual(powerAt(123456789, floors));
  });
  it("a disaster darkens its floor and stops its elevators until the crews clear it", () => {
    const p = { gridUp: true, backupOn: false, fuel: 1, demandKw: 780, supplyKw: 4000, disaster: { kind: "FIRE" as const, floorId: "02", startedAt: 0, until: 1 } };
    expect(floorDark(p, "02")).toBe(true);
    expect(floorDark(p, "03")).toBe(false);
    expect(elevatorsRun(p, "02")).toBe(false);
  });
});
