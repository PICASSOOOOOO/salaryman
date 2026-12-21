import { describe, it, expect } from "vitest";
import { BREEDS, parsePetKind, petKind, straysToday, isPetFood } from "./pets";
describe("pets", () => {
  it("round-trips the renderer kind", () => {
    const k = petKind(BREEDS[0]); const p = parsePetKind(k)!;
    expect(p.species).toBe("dog"); expect(p.color).toBe(BREEDS[0].color);
  });
  it("same strays for everyone on a day", () => {
    const spots = [{ x: 1, y: 1 }, { x: 5, y: 5 }, { x: 9, y: 9 }];
    expect(straysToday(400, spots)).toEqual(straysToday(400, spots));
    expect(straysToday(400, spots).length).toBeGreaterThan(0);
  });
  it("knows what a stray eats", () => {
    expect(isPetFood("KRAKK RICE CRACKERS")).toBe(true);
    expect(isPetFood("VOLT COLA")).toBe(false);
  });
});
