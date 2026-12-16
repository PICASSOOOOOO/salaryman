import { describe, expect, it } from "vitest";
import { roomAt, sameRoom } from "./rooms";
import { PLATE } from "./tower-floors";

describe("rooms are their own scenes", () => {
  it("a unit, the walkway, the corridor and a doorway are different rooms", () => {
    const unit = roomAt(40, 85);
    expect(unit.x1).toBe(PLATE.walkX0);
    expect(roomAt(167, 250).id).toBe("walkway");
    expect(roomAt(167, 40).id).toBe("corridor");
    expect(roomAt(PLATE.walkX0, 85).id.endsWith("-door")).toBe(true);
  });
  it("two units are separate; one unit is one room", () => {
    expect(sameRoom({ x: 40, y: 85 }, { x: 40, y: 155 })).toBe(false);
    expect(sameRoom({ x: 20, y: 70 }, { x: 60, y: 100 })).toBe(true);
    expect(sameRoom({ x: 40, y: 85 }, { x: 290, y: 85 })).toBe(false);
  });
});
