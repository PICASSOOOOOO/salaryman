import { describe, expect, it } from "vitest";
import { BODIES, FACTIONS, manner, parseOrigin, startStats } from "./origins";
import { PLAYER_START_STATS } from "./stats";

describe("origins", () => {
  it("every faction has a bonus, a penalty and a backstory", () => {
    for (const f of Object.values(FACTIONS)) {
      expect(Object.keys(f.plus).length).toBeGreaterThan(0);
      expect(Object.keys(f.minus).length).toBeGreaterThan(0);
      expect(f.backstory.length).toBeGreaterThan(10);
    }
  });
  it("faction and body change the starting stats", () => {
    expect(startStats({ body: "man", faction: "outlander" }).stealth).toBe(PLAYER_START_STATS.stealth + 2);
    expect(startStats({ body: "man", faction: "suit" }).energy).toBe(PLAYER_START_STATS.energy - 1);
    expect(startStats({ body: "replicant", faction: "citizen" }).tech).toBe(PLAYER_START_STATS.tech + 1);
    expect(BODIES.woman.line).toContain("purse");
  });
  it("people treat you by faction, and a replicant meets prejudice", () => {
    expect(new Set([manner({ body: "man", faction: "suit" }), manner({ body: "man", faction: "outlander" }), manner({ body: "man", faction: "citizen" })]).size).toBe(3);
    expect(manner({ body: "replicant", faction: "suit" })).not.toBe(manner({ body: "man", faction: "suit" }));
  });
  it("reads a saved origin defensively", () => {
    expect(parseOrigin({ body: "woman", faction: "suit" })).toEqual({ body: "woman", faction: "suit" });
    expect(parseOrigin({ body: "x", faction: "suit" })).toBeNull();
    expect(parseOrigin(null)).toBeNull();
  });
});
