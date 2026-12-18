import { describe, expect, it } from "vitest";
import { dealerAt } from "./drugs";

describe("dealers", () => {
  it("the family table switches at 4 AM and 8 PM", () => {
    expect(dealerAt("dealer-09", new Date(2026, 11, 19, 12)).name).toBe("ROOK");
    expect(dealerAt("dealer-09", new Date(2026, 11, 19, 22)).name).toBe("TALLY");
  });
  it("the lobby corners never share a dealer", () => {
    const d = new Date(2026, 11, 19, 21);
    expect(dealerAt("dealer-01w", d).name).not.toBe(dealerAt("dealer-01e", d).name);
  });
});
