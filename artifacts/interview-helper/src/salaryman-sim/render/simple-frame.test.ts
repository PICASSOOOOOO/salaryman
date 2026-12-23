import { describe, expect, it } from "vitest";
import { centerOf } from "./SimpleCanvas";

describe("[SIMPLE] the view stops at the walls", () => {
  const floor = { floorWidth: 100, floorHeight: 170 };
  const W = 440, H = 956, cw = 8, ch = 11;
  const rowAt = (cy: number, screenY: number) => (screenY - H / 2) / ch + cy;
  it("keeps you in the middle away from the walls", () => {
    expect(centerOf(floor, W, H, cw, ch, { x: 50, y: 80 }).x).toBe(50);
  });
  it("shows no more than a sliver past the front door, above the controls", () => {
    const c = centerOf(floor, W, H, cw, ch, { x: 50, y: 165 });
    expect(rowAt(c.y, H - 195)).toBeLessThan(173);
    expect(165).toBeLessThan(rowAt(c.y, H - 195)); // you are still in view
  });
  it("stops at the side walls too", () => {
    expect(centerOf(floor, W, H, cw, ch, { x: 1, y: 80 }).x).toBeGreaterThan(20);
  });
  it("follows whatever it is sent to watch, wherever that is", () => {
    expect(centerOf({ ...floor, watch: { x: 2, y: 2 } } as never, W, H, cw, ch, { x: 2, y: 2 })).toEqual({ x: 2, y: 2 });
  });
});
