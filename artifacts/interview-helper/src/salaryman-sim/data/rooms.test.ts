import { describe, expect, it } from "vitest";
import { roomAt, sameRoom } from "./rooms";
import { PLATE } from "./tower-floors";

describe("rooms are their own scenes", () => {
  it("a unit, the walkway, the corridor and a doorway are different rooms", () => {
    const unit = roomAt(40, 85);
    expect(unit.x1).toBe(PLATE.walkX0);
    expect(roomAt(120, 195).id).toBe("walkway");
    expect(roomAt(120, 30).id).toBe("corridor");
    expect(roomAt(PLATE.walkX0, 62).id.endsWith("-door")).toBe(true);
  });
  it("two units are separate; one unit is one room", () => {
    expect(sameRoom({ x: 40, y: 60 }, { x: 40, y: 100 })).toBe(false);
    expect(sameRoom({ x: 20, y: 45 }, { x: 50, y: 60 })).toBe(true);
    expect(sameRoom({ x: 40, y: 60 }, { x: 200, y: 60 })).toBe(false);
  });
});
