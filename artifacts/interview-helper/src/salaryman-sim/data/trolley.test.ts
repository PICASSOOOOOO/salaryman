import { describe, it, expect } from "vitest";
import { unloadFor, TROLLEY_CAP, isTrolley } from "./trolley";
import { crateFor } from "./labor";
describe("hand trolley", () => {
  it("unloads only the shop's crates", () => {
    const r = unloadFor([crateFor("STEEP"), crateFor("HAUS NOIR"), crateFor("STEEP")], "STEEP");
    expect(r.n).toBe(2); expect(r.left).toEqual([crateFor("HAUS NOIR")]);
  });
  it("holds four", () => { expect(TROLLEY_CAP).toBe(4); expect(isTrolley("HAND TROLLEY")).toBe(true); });
});
