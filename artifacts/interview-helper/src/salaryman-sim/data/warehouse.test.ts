import { describe, expect, it } from "vitest";
import { shipIn, stored, takeOut } from "./warehouse";
import { placePiece } from "./build";
describe("city warehouse", () => {
  it("ships in and takes out", () => {
    let w = shipIn({}, "sofa");
    expect(stored(w, "sofa")).toBe(1);
    w = takeOut(w, "sofa")!;
    expect(stored(w, "sofa")).toBe(0);
    expect(takeOut(w, "sofa")).toBeNull();
  });
  it("a piece from the warehouse places free", () => {
    const r = placePiece("03-01", "sofa", 0, 0, [], false, 0, 0, 1);
    expect(r.ok || r.reason !== "short").toBe(true);
  });
});
