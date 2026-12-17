import { describe, expect, it } from "vitest";
import { capFor, deliver, onShelf, takeOne, RESTOCK_EVERY_MS } from "./supply";
describe("shelves", () => {
  it("run out and restock from the dock", () => {
    let s = { counts: {}, lastDelivery: 0 };
    for (let i = 0; i < 12; i++) s = takeOne(s, "Cafe", "COFFEE", 4)!;
    expect(onShelf(s, "Cafe", "COFFEE", 4)).toBe(0);
    expect(takeOne(s, "Cafe", "COFFEE", 4)).toBeNull();
    s = deliver(s, RESTOCK_EVERY_MS, () => capFor(4));
    expect(onShelf(s, "Cafe", "COFFEE", 4)).toBe(6);
  });
});

import { restockShop as rs } from "./supply";
describe("a courier at the counter", () => {
  it("tops that shop up by one delivery, never past the cap", () => {
    const s = { counts: { "Cafe::COFFEE": 1, "Cafe::SODA": 11 }, lastDelivery: 0 };
    const n = rs(s, "Cafe", [{ name: "COFFEE", price: 4 }, { name: "SODA", price: 3 }, { name: "TABLE", price: 5, service: true }]);
    expect(n.counts["Cafe::COFFEE"]).toBe(7);
    expect(n.counts["Cafe::SODA"]).toBe(12);
    expect(n.counts["Cafe::TABLE"]).toBeUndefined();
  });
});

import { capFor as capFor2, perDelivery, isConsumable, CONSUMABLE_CAP } from "./supply";
describe("consumables rarely run out", () => {
  it("food and drink get a deep shelf and big deliveries", () => {
    expect(capFor2(3, true)).toBe(CONSUMABLE_CAP);
    expect(perDelivery(CONSUMABLE_CAP)).toBe(30);
    expect(perDelivery(5)).toBe(6);
    expect(isConsumable({ use: "regen:JUICE" })).toBe(true);
    expect(isConsumable({ use: "carry" })).toBe(false);
  });
});
