import { describe, expect, it } from "vitest";
import { roomAt, soundPath } from "./rooms";
import { PLATE } from "./tower-floors";

const find = (test: (id: string) => boolean) => {
  for (let y = 0; y < PLATE.height; y++) for (let x = 0; x < PLATE.width; x++) if (test(roomAt(x, y).id)) return { x, y };
  throw new Error("none");
};

describe("sound paths", () => {
  it("is clear in the same room, softened through glass, muffled through walls", () => {
    const walk = find((id) => id === "walkway");
    const inner = find((id) => /^w\d+$/.test(id));
    const outer = find((id) => /^wo\d+$/.test(id));
    expect(soundPath(walk, walk)).toBe("same");
    expect(soundPath(walk, inner)).toBe("glass");
    expect(soundPath(walk, outer)).toBe("wall");
  });
  it("an open doorway carries to the hall it opens onto", () => {
    const door = find((id) => /^w\d+-door$/.test(id));
    const walk = find((id) => id === "walkway");
    expect(soundPath(door, walk)).toBe("open");
  });
});
