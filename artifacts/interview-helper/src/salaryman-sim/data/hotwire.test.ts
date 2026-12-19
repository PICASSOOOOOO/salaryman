import { describe, expect, it } from "vitest";
import { hotwireOdds, rideFromSprite } from "./vehicles";

describe("stealing a parked ride", () => {
  it("is rare with no skill and better with tech and hands, capped", () => {
    const raw = hotwireOdds(0, 0, "scooter-rosso_electric_");
    expect(raw).toBeLessThan(0.05);
    expect(hotwireOdds(5, 5, "scooter-rosso_electric_")).toBeGreaterThan(raw * 5);
    expect(hotwireOdds(10, 10, "scooter-rosso_electric_")).toBeLessThanOrEqual(0.6);
    expect(hotwireOdds(4, 4, "scooter-rosso_gas_")).toBeLessThan(hotwireOdds(4, 4, "scooter-rosso_electric_"));
  });
  it("reads a parked ride's sprite", () => {
    expect(rideFromSprite("scooter-giallo_electric_rack,cart")).toEqual({ paint: "giallo", engine: "electric", cart: true, ape: false, mods: ["rack"] });
    expect(rideFromSprite("scooter-rosso_gas_")).toEqual({ paint: "rosso", engine: "gas", cart: false, ape: false, mods: [] });
  });
});
