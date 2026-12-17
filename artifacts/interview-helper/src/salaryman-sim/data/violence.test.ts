import { describe, expect, it } from "vitest";
import { violenceOf } from "./violence";
describe("violence", () => {
  it("is rare for ordinary people and higher for hard trades and hard tempers", () => {
    expect(violenceOf({})).toBeLessThan(0.1);
    const hard = violenceOf({ role: "guard", personality: { traits: ["reckless", "blunt", "competitive"], temper: "stern", voiceMood: "angry" } });
    const soft = violenceOf({ role: "guard", personality: { traits: ["kind", "patient", "shy"], temper: "warm", voiceMood: "happy" } });
    expect(hard).toBeGreaterThan(0.6);
    expect(soft).toBeLessThan(0.15);
  });
});
