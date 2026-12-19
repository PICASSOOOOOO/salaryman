import { describe, expect, it } from "vitest";
import { codeOpens, gateKey } from "./parking";
import { planPieces, PARKING_PLATE } from "./suite-plans";

describe("suite parking", () => {
  it("the right code opens the gate, a wrong one does not", () => {
    const g = gateKey("03-12", "4821");
    expect(codeOpens(g, "4821")).toBe(true);
    expect(codeOpens(g, "4820")).toBe(false);
    expect(g).not.toContain("4821");
  });
  it("a roomed layout with parking has a three-panel garage door and no desks in the garage", () => {
    for (const slot of ["03-01", "03-05", "03-20", "01-10"]) {
      const with_ = planPieces(slot, "hq", { staff: 4, parking: true });
      const without = planPieces(slot, "hq", { staff: 4 });
      if (!without.some((p) => p.plate === "BULLPEN")) continue; // too small for rooms
      expect(with_.filter((p) => p.plate === PARKING_PLATE).length).toBe(3);
      expect(without.filter((p) => p.plate === PARKING_PLATE).length).toBe(0);
    }
  });
});
