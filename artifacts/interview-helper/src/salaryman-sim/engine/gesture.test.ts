import { describe, expect, it } from "vitest";
import { TWIST_STEP, angleDelta, twistStep } from "./gesture";

describe("two finger twist", () => {
  it("wraps across the half turn", () => {
    expect(angleDelta(Math.PI - 0.1, -Math.PI + 0.1)).toBeCloseTo(0.2, 5);
    expect(angleDelta(0, -0.3)).toBeCloseTo(-0.3, 5);
  });
  it("turns once the twist is far enough, in either direction", () => {
    expect(twistStep(0, TWIST_STEP * 0.5)).toEqual({ acc: TWIST_STEP * 0.5, turn: 0 });
    expect(twistStep(TWIST_STEP * 0.5, TWIST_STEP * 0.6).turn).toBe(1);
    expect(twistStep(0, -TWIST_STEP * 1.1)).toEqual({ acc: 0, turn: -1 });
  });
});
