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
