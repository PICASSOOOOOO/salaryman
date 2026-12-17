import { describe, expect, it } from "vitest";
import { applyServer, localChanges, type Known } from "./shared-items";
import type { SimProp } from "../engine/types";
const litter = (id: string, x = 1): SimProp => ({ id, kind: "item", sprite: "litter", x, y: 1, solid: false, interaction: "pickup" });
describe("shared floors", () => {
  it("takes the server's items and removals", () => {
    const props = new Map<string, SimProp>([["litter-a", litter("litter-a")]]);
    const known: Known = new Map([["litter-a", "litter"]]);
    applyServer(props, known, [{ id: "litter-a", sprite: "litter", x: 1, y: 1, removed: true }, { id: "litter-b", sprite: "litter", x: 2, y: 2, interaction: "pickup" }]);
    expect(props.has("litter-a")).toBe(false);
    expect(props.has("litter-b")).toBe(true);
  });
  it("sends only what this client changed, never removes cash (that is a claim)", () => {
    const props = new Map<string, SimProp>([["litter-new", litter("litter-new")], ["lamp-01-3-4", { id: "lamp-01-3-4", kind: "item", sprite: "lamp-lit", x: 3, y: 4, solid: false }]]);
    const known: Known = new Map([["lamp-01-3-4", "lamp-dead"], ["litter-gone", "litter"], ["cash-drop-1", "cash-drop"]]);
    const c = localChanges(props, known);
    expect(c.put.map((p) => p.id).sort()).toEqual(["lamp-01-3-4", "litter-new"]);
    expect(c.remove).toEqual(["litter-gone"]);
  });
});
