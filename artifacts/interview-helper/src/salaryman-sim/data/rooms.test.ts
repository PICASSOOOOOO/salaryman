import { describe, expect, it } from "vitest";
import { roomAt, sameRoom } from "./rooms";
import { PLATE, frontX } from "./tower-floors";

describe("rooms are their own scenes", () => {
  it("a unit, the walkway, the corridor and a doorway are different rooms", () => {
    const unit = roomAt(60, 85);
    expect(unit.x1).toBe(frontX(3, true));
    expect(roomAt(114, 185).id).toBe("walkway");
    expect(roomAt(114, 15).id).toBe("corridor");
    expect(roomAt(frontX(3, true), 79).id.endsWith("-door")).toBe(true);
    expect(roomAt(40, 90).id).toBe("w-service");
  });
  it("two units are separate; one unit is one room", () => {
    expect(sameRoom({ x: 60, y: 60 }, { x: 60, y: 80 })).toBe(false);
    expect(sameRoom({ x: 20, y: 70 }, { x: 60, y: 70 })).toBe(false);
    expect(sameRoom({ x: 50, y: 50 }, { x: 80, y: 60 })).toBe(true);
    expect(sameRoom({ x: 10, y: 215 }, { x: 40, y: 215 })).toBe(false);
    expect(sameRoom({ x: 60, y: 70 }, { x: 170, y: 70 })).toBe(false);
  });
});
