import { describe, it, expect } from "vitest";
import { secretaryFor, teamFor, secretaryById, deskGreeting } from "./secretaries";

describe("full-service secretaries", () => {
  it("each player's desk team is their own: different people, different manners", () => {
    const a = teamFor("alpha01"), b = teamFor("bravo02");
    expect(new Set(a.map((s) => s.name)).size).toBe(3);
    expect(a.map((s) => s.name)).not.toEqual(b.map((s) => s.name));
    const tempers = new Set([...teamFor("t1"), ...teamFor("t2"), ...teamFor("t3"), ...teamFor("t4")].map((s) => s.temper));
    expect(tempers.size).toBeGreaterThan(2);
  });
  it("the same id always gives the same person, and a new gen a new one", () => {
    expect(secretaryFor("x", 1).name).toBe(secretaryFor("x", 1).name);
    expect(secretaryById(secretaryFor("x", 2, 3).id)?.name).toBe(secretaryFor("x", 2, 3).name);
    expect(secretaryFor("x", 0, 0).id).not.toBe(secretaryFor("x", 0, 1).id);
  });
  it("greets in their own manner", () => {
    const s = secretaryFor("x", 0);
    expect(deskGreeting(s, 9, 2).length).toBeGreaterThan(5);
  });
});
