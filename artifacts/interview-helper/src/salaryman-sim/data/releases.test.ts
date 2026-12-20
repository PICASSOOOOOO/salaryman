import { describe, expect, it } from "vitest";
import { collectorValue, onSale, quarterOf, RIDE_LINES } from "./releases";
import { tradeFor, tradeItem } from "./trades";
import { parseRide } from "./vehicles";

describe("ride releases", () => {
  it("counts quarters from Dec 2026", () => {
    expect(quarterOf(Date.UTC(2026, 11, 20))).toBe(0);
    expect(quarterOf(Date.UTC(2027, 2, 1))).toBe(1);
    expect(quarterOf(Date.UTC(2027, 5, 15))).toBe(2);
  });
  it("shows only this quarter's lines on the floor", () => {
    const at = (t: number) => tradeFor("Vehicles").stock.filter((s) => s.use?.startsWith("ride:") && onSale(s, t)).map((s) => s.name);
    const dec = at(Date.UTC(2026, 11, 20));
    expect(dec).toContain("150 ROSSO");
    expect(dec.some((n) => n.startsWith("VM 125"))).toBe(false);
    const jun = at(Date.UTC(2027, 5, 15));
    expect(jun).not.toContain("150 ROSSO");
    expect(jun.some((n) => n.startsWith("VM 125"))).toBe(true);
    expect(jun.some((n) => n.startsWith("150 STANDARD"))).toBe(true);
    // the last line before 1980 stays
    expect(at(Date.UTC(2032, 0, 1)).some((n) => n.startsWith("125 ET3"))).toBe(true);
  });
  it("older classics are worth more once out of production", () => {
    const t = tradeItem("150 ROSSO")!;
    expect(collectorValue(t.price, t.use, 100, Date.UTC(2026, 11, 20))).toBe(t.price);
    expect(collectorValue(t.price, t.use, 100, Date.UTC(2028, 0, 1))).toBeGreaterThan(t.price * 1.4);
  });
  it("keeps the line on the ride record and maps old CARGO TRUCK names", () => {
    expect(parseRide(RIDE_LINES[0].items[0].use!).line).toBe("vm");
    expect(parseRide(RIDE_LINES[0].items[0].use!).engine).toBe("gas");
    expect(tradeItem("CARGO TRUCK GIALLO")?.use).toBe("ride:giallo:ape");
  });
});
