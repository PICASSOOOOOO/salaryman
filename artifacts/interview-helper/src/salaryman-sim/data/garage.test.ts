import { describe, expect, it } from "vitest";
import { baysAt, owners, ridingOf, rideTalk } from "./garage";
import { broken, partCost, partsOf, repairCost, setPart, wearParts, type Scooter } from "./vehicles";

describe("parts", () => {
  it("wear tires and brakes first, fix one part on its own", () => {
    const s: Scooter = { paint: "mint", engine: "electric", cond: 100, mods: [] };
    wearParts(s, 30);
    const r = partsOf(s);
    expect(r.tires).toBeLessThan(r.body);
    expect(s.cond).toBeCloseTo(70, 0);
    expect(partCost(s, "tires")).toBeGreaterThan(30);
    expect(repairCost(s)).toBeLessThan((["engine", "electrics", "brakes", "tires", "lights", "body"] as const).reduce((a, p) => a + partCost(s, p), 0));
    setPart(s, "tires");
    expect(partsOf(s).tires).toBe(100);
    expect(broken(s)).toBe(false);
  });
  it("an old save takes its condition for every part", () => {
    expect(partsOf({ paint: "rosso", engine: "gas", cond: 40, mods: [] }).engine).toBe(40);
  });
});

describe("riders", () => {
  it("some own, some save, the same every time", () => {
    const list = owners(400);
    expect(list.length).toBeGreaterThan(50);
    expect(ridingOf(list[0].id, 400)?.kind).toBe("owner");
    expect(rideTalk(list[0].id, 400)).toMatch(/150|CART/);
  });
  it("savers become owners over time", () => {
    expect(owners(800).length).toBeGreaterThanOrEqual(owners(400).length);
  });
  it("bays are empty at night and busy by day", () => {
    expect(baysAt(new Date(2026, 11, 19, 3), 6).every((b) => b === null)).toBe(true);
    const day = baysAt(new Date(2026, 11, 19, 11), 6);
    expect(day.length).toBe(6);
    expect(baysAt(new Date(2026, 11, 19, 11), 6)).toEqual(day);
  });
});

import { capacityOf, hasSeat, loadOf, seatsOf, weightOf } from "./cargo";
describe("weight and seats", () => {
  const ape: Scooter = { paint: "giallo", engine: "electric", cond: 100, mods: [], body: "ape" };
  const vespa: Scooter = { paint: "rosso", engine: "gas", cond: 100, mods: [] };
  it("the cargo truck carries 60 units, six crates", () => {
    expect(capacityOf(ape)).toBe(60);
    expect(loadOf(Array(6).fill("CRATE FOR NEON NOODLE"))).toBe(60);
    expect(weightOf("VOLT COLA")).toBe(1);
    expect(capacityOf({ ...vespa, mods: ["rack"] })).toBe(16);
  });
  it("four up on a 150, three in the back and two kids on the truck", () => {
    const r = (n: number, kid = false) => Array.from({ length: n }, (_, i) => ({ id: `${kid}${i}`, name: "X", kid }));
    expect(hasSeat(vespa, r(2), false)).toBe(true);
    expect(hasSeat(vespa, r(3), false)).toBe(false);
    expect(seatsOf(ape)).toEqual({ adults: 3, kids: 2 });
    expect(hasSeat(ape, [...r(3), ...r(1, true)], true)).toBe(true);
    expect(hasSeat(ape, [...r(3), ...r(2, true)], true)).toBe(false);
    expect(hasSeat(ape, r(3), false)).toBe(false);
  });
});
