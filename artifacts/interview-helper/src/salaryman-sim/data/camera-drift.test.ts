import { describe, expect, it } from "vitest";
import { cameraDrift, MAX_TURN } from "./camera-drift";
describe("the slow glide of a scene", () => {
  it("starts at the player's own view, at rest", () => {
    expect(Math.abs(cameraDrift(0, 0).yaw)).toBe(0);
    expect(Math.abs(cameraDrift(0.1, 0).yaw)).toBeLessThan(0.0005);
  });
  it("never turns far, and never fast", () => {
    for (let s = 0; s < 4; s++) for (let t = 0; t < 180; t += 0.1) {
      const a = cameraDrift(t, s), b = cameraDrift(t + 0.1, s);
      expect(Math.abs(a.yaw)).toBeLessThanOrEqual(MAX_TURN);
      expect(Math.abs(b.yaw - a.yaw) / 0.1).toBeLessThan(0.02); // about a degree a second at the very most
      expect(a.tilt).toBeLessThan(0.13); expect(a.push).toBeLessThan(0.121);
    }
  });
  it("glides a different path each scene", () => {
    expect(new Set([0, 1, 2, 3].map((s) => cameraDrift(12, s).yaw.toFixed(4))).size).toBe(4);
  });
});
