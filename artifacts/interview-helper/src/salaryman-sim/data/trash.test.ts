import { describe, expect, it } from "vitest";
import { sweepRoute } from "./trash";
describe("the B1 trash crew", () => {
  it("walks the litter nearest first, up to the trip size", () => {
    const r = sweepRoute({ x: 0, y: 0 }, [{ x: 10, y: 0 }, { x: 1, y: 0 }, { x: 5, y: 0 }], 2);
    expect(r).toEqual([{ x: 1, y: 0 }, { x: 5, y: 0 }]);
  });
});
