import { describe, expect, it } from "vitest";
import { AI_GROUPS, chainOf, directReports, ROSTER, buildUnits, headCount, staffOf, thinkersAt } from "./roster";

describe("tower roster", () => {
  it("gives every unit a manager and a shift lead, and every shop an owner", () => {
    for (const u of buildUnits()) {
      const crew = staffOf(u.id);
      expect(crew.filter((n) => n.rank === "manager")).toHaveLength(1);
      expect(crew.filter((n) => n.rank === "shift-lead")).toHaveLength(1);
      expect(crew.filter((n) => n.rank === "owner")).toHaveLength(u.owner ? 1 : 0);
    }
  });
  it("covers the 40 floor tenants, the basement departments, the lobby and the crews", () => {
    const { units, total } = headCount();
    expect(units).toBeGreaterThanOrEqual(40 + 16 + 3);
    expect(total).toBeGreaterThan(250);
  });
  it("makes everyone unique: name, id and face", () => {
    expect(new Set(ROSTER.map((n) => n.name)).size).toBe(ROSTER.length);
    expect(new Set(ROSTER.map((n) => n.id)).size).toBe(ROSTER.length);
    const faces = new Set(ROSTER.map((n) => JSON.stringify(n.face)));
    expect(faces.size).toBeGreaterThan(ROSTER.length * 0.97);
  });
  it("gives everyone a personality, a backstory and a boss", () => {
    for (const n of ROSTER) {
      expect(new Set(n.personality.traits).size).toBe(3);
      expect(n.backstory.length).toBeGreaterThan(40);
      if (n.rank !== "director") expect(n.reportsTo).toBeTruthy();
    }
  });
  it("is stable between runs", () => {
    expect(ROSTER[5].name).toBe(ROSTER[5].name);
    expect(ROSTER.find((n) => n.rank === "director")!.id).toBe("npc:tower:director");
  });
  it("splits the AI evenly so each tick only a slice thinks", () => {
    const sizes = Array.from({ length: AI_GROUPS }, (_, g) => ROSTER.filter((n) => n.aiGroup === g).length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    expect(thinkersAt(3).every((n) => n.aiGroup === 3)).toBe(true);
    expect(thinkersAt(3 + AI_GROUPS)).toEqual(thinkersAt(3));
  });
  it("has a real chain of command up to the Building Director", () => {
    const director = ROSTER.find((n) => n.rank === "director")!;
    for (const n of ROSTER) {
      if (n === director) continue;
      const chain = chainOf(n.id);
      expect(chain[chain.length - 1]).toBe(director);
      expect(chain.length).toBeLessThanOrEqual(5);
    }
    const guard = ROSTER.find((n) => n.title === "Guard")!;
    expect(chainOf(guard.id).map((n) => n.rank)).toEqual(["shift-lead", "manager", "division-head", "director"]);
    const shopStaff = ROSTER.find((n) => n.unitId === "03-tea" && n.rank === "staff")!;
    expect(chainOf(shopStaff.id).map((n) => n.rank)).toEqual(["shift-lead", "manager", "owner", "division-head", "director"]);
    expect(directReports(director.id).every((n) => n.rank === "division-head")).toBe(true);
  });
});

import { counterPerson } from "./roster";
describe("counter", () => {
  it("owner at key hours, manager in the day, shift lead at night", () => {
    expect(counterPerson("03-tea", 11)?.rank).toBe("owner");
    expect(counterPerson("03-tea", 14)?.rank).toBe("manager");
    expect(counterPerson("03-tea", 23)?.rank).toBe("shift-lead");
    expect(counterPerson("02-banco-ombra", 11)?.rank).toBe("manager");
  });
});
