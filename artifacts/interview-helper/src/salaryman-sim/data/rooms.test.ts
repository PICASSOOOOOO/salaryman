import { describe, expect, it } from "vitest";
import { roomAt, sameRoom } from "./rooms";
import { PLATE } from "./tower-floors";

describe("rooms are their own scenes", () => {
  it("a suite, the concourse and a doorway are different rooms", () => {
    const suite = roomAt(60, 50);
    expect(suite.y1).toBe(PLATE.northWall);
    expect(roomAt(60, 167).id).toBe("concourse");
    expect(roomAt(60, PLATE.northWall).id.startsWith("door-n")).toBe(true);
  });
  it("two suites side by side are separate", () => {
    expect(sameRoom({ x: 60, y: 50 }, { x: 200, y: 50 })).toBe(false);
    expect(sameRoom({ x: 20, y: 50 }, { x: 60, y: 90 })).toBe(true);
  });
});
