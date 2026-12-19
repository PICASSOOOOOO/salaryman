import { describe, expect, it } from "vitest";
import { freeName } from "./market";
import { capFor, deliver, restockShop } from "./supply";
import { tradeItem } from "./trades";

describe("finite vehicles and second-hand names", () => {
  it("three of each ride a city, never restocked", () => {
    expect(capFor(12000, false, "150 ELECTRIC ROSSO")).toBe(3);
    const s = { counts: { "Vehicles::150 ROSSO": 0, "Cafe::NIGHT OWL DRIP": 0 }, lastDelivery: 0 };
    const d = deliver(s, 5 * 3_600_000, () => 3);
    expect(d.counts["Vehicles::150 ROSSO"]).toBe(0);
    expect(d.counts["Cafe::NIGHT OWL DRIP"]).toBeGreaterThan(0);
    expect(restockShop(s, "Vehicles", [{ name: "150 ROSSO", price: 48000 }]).counts["Vehicles::150 ROSSO"]).toBe(0);
  });
  it("a second 150 ROSSO is #2 and still rides", () => {
    expect(freeName("150 ROSSO", ["150 ROSSO"])).toBe("150 ROSSO #2");
    expect(freeName("150 ROSSO", [])).toBe("150 ROSSO");
    expect(tradeItem("150 ROSSO #2")?.use).toBe("ride:rosso:gas");
  });
});
