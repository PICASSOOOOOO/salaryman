import { describe, expect, it } from "vitest";
import { roomAt, sameRoom } from "./rooms";
import { PLATE, frontX } from "./tower-floors";
import { X218 as A, Y218 as B } from "./plate-cuts";

describe("rooms are their own scenes", () => {
  it("a unit, the walkway, the corridor and a doorway are different rooms", () => {
    const unit = roomAt(A(60), B(85));
    expect(unit.x1).toBe(frontX(2, true));
    expect(roomAt(A(114), B(185)).id).toBe("walkway");
    expect(roomAt(A(114), B(15)).id).toBe("corridor");
    expect(roomAt(frontX(2, true), B(79)).id.endsWith("-door")).toBe(true);
    expect(roomAt(A(40), B(90)).id).toBe("w-service");
  });
  it("two units are separate; one unit is one room", () => {
    expect(sameRoom({ x: A(60), y: B(60) }, { x: A(60), y: B(80) })).toBe(false);
    expect(sameRoom({ x: A(20), y: B(70) }, { x: A(60), y: B(70) })).toBe(false);
    expect(sameRoom({ x: A(50), y: B(50) }, { x: A(80), y: B(60) })).toBe(true);
    expect(sameRoom({ x: A(10), y: B(215) }, { x: A(40), y: B(215) })).toBe(false);
    expect(sameRoom({ x: A(60), y: B(70) }, { x: A(170), y: B(70) })).toBe(false);
  });
});
