import { describe, expect, it } from "vitest";
import { ROSTER, buildUnits, staffOf } from "./roster";
import { HOUSING, assignHomes, buildLedger, dailyWage, isAsleep, isWorking, shiftOf, sleepWindow, towerBooks, whereAt } from "./lives";

describe("wages and housing", () => {
  it("pays by rank", () => {
    const by = (r: string) => dailyWage(ROSTER.find((n) => n.rank === r)!);
    expect(by("director")).toBeGreaterThan(by("division-head"));
    expect(by("manager")).toBeGreaterThan(by("shift-lead"));
    expect(by("shift-lead")).toBeGreaterThan(by("staff"));
  });
  it("puts the poorest in the hostel and the richest in apartments, and everyone has a home", () => {
    const homes = assignHomes();
    expect(homes.size).toBe(ROSTER.length);
    const director = ROSTER.find((n) => n.rank === "director")!;
    expect(homes.get(director.id)!.kind).toBe("apartment");
    expect(ROSTER.filter((n) => n.rank === "staff").some((n) => homes.get(n.id)!.kind === "hostel")).toBe(true);
    for (const kind of ["hostel", "hotel", "apartment"] as const) expect([...homes.values()].filter((h) => h.kind === kind).length).toBeLessThanOrEqual(HOUSING[kind].capacity);
  });
  it("never lets rent eat more than half a wage", () => {
    for (const r of buildLedger()) expect(r.rent).toBeLessThanOrEqual(r.wage * 0.5 + 1);
  });
  it("uses all three kinds of home", () => {
    const { residents } = towerBooks();
    expect(residents.hostel).toBeGreaterThan(0);
    expect(residents.hotel).toBeGreaterThan(0);
    expect(residents.apartment).toBeGreaterThan(0);
  });
});

describe("sleep and shifts", () => {
  it("gives everyone a sleep window that never overlaps their work", () => {
    for (const n of ROSTER) {
      const { hours } = sleepWindow(n);
      expect(hours).toBeGreaterThanOrEqual(6);
      for (let h = 0; h < 24; h++) expect(isAsleep(n, h) && isWorking(n, h)).toBe(false);
    }
  });
  it("keeps the always-open units staffed every hour of the day", () => {
    for (const slug of ["lumen-care-clinic", "hostel", "corporate-security", "lobby", "jail", "collections"]) {
      const u = buildUnits().find((x) => x.id.endsWith(slug))!;
      const crew = staffOf(u.id).filter((n) => n.rank !== "owner");
      for (let h = 0; h < 24; h++) expect(crew.some((n) => isWorking(n, h)), `${slug} at ${h}`).toBe(true);
    }
  });
  it("puts sleepers at home and workers at their post", () => {
    const homes = assignHomes();
    const n = ROSTER.find((x) => x.rank === "manager")!;
    expect(shiftOf(n)).toBe("day");
    expect(whereAt(n, 3, homes).doing).toBe("sleeping");
    expect(whereAt(n, 10, homes)).toEqual({ doing: "working", floorId: n.unitId.slice(0, 2) });
  });
});

describe("the books", () => {
  it("accounts for every fiat: wages = rent + shop spending + savings", () => {
    const b = towerBooks();
    expect(b.people).toBe(ROSTER.length);
    expect(b.wages).toBe(b.paidByPabloCorp + b.paidByShops);
    expect(b.wages).toBe(b.rentToHostel + b.rentToHotel + b.rentToRealEstate + b.spentInShops + b.saved);
    expect(b.saved).toBeGreaterThanOrEqual(0);
  });
});
