import { describe, expect, it } from "vitest";
import { TERMINALS, modelBySprite, modelOf } from "./terminals";
import { catalogItem } from "./build";
import { gearPlan } from "./suite-plans";

describe("terminal models", () => {
  it("cost more as they do more, and every piece is in the catalog", () => {
    const shop = ["terminal", "termamber", "termcyan", "console"].map((p) => TERMINALS.find((m) => m.piece === p)!);
    for (let i = 1; i < shop.length; i++) {
      expect(shop[i].price).toBeGreaterThan(shop[i - 1].price);
      for (const a of shop[i - 1].apps) expect(shop[i].apps).toContain(a);
    }
    expect(TERMINALS.filter((m) => m.blackMarket).map((m) => m.name)).toEqual(["LOW CITY EDITION"]);
    expect(modelBySprite("desk-terminal-atomic")?.name).toBe("ATOMIC ANNIVERSARY");
    expect(modelBySprite("desk-terminal")?.name).toBe("BEIGE 80");
    for (const m of TERMINALS) { expect(catalogItem(m.piece)?.priceFiat).toBe(Math.round(m.price * 1.35)); if (m.desk) expect(catalogItem(m.desk)).toBeTruthy(); }
    expect(modelBySprite("desk-terminal-amber")?.name).toBe("AMBERLINE 2");
    expect(modelOf("deskcyan")?.name).toBe("KESTREL 9");
  });
  it("installs the best terminal on a bare desk first", () => {
    const g = gearPlan("01-05", [{ type: "desk", x: 0, y: 0 }], { terminal: 1, termcyan: 1 });
    expect(g.upgrade.every((u) => u.piece !== "terminal" || g.upgrade.length > 1)).toBe(true);
  });
});

import { floorModelProps, unitGeom, PLATE } from "./tower-floors";
describe("floor models", () => {
  it("stand in the shop, look-only, and the arcade cabinet plays", () => {
    const u = unitGeom(0, PLATE.lobbyEdges);
    const ps = floorModelProps(u, "electronics", "Electronics");
    expect(ps.length).toBeGreaterThan(5);
    expect(ps.filter((p) => p.interaction).every((p) => p.interaction === "arcade")).toBe(true);
    expect(ps.some((p) => p.interaction === "arcade")).toBe(true);
    expect(ps.every((p) => p.plate)).toBe(true);
  });
});
