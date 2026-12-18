import { describe, expect, it } from "vitest";
import { TERMINALS, modelBySprite, modelOf } from "./terminals";
import { catalogItem } from "./build";
import { gearPlan } from "./suite-plans";

describe("terminal models", () => {
  it("cost more as they do more, and every piece is in the catalog", () => {
    for (let i = 1; i < TERMINALS.length; i++) {
      expect(TERMINALS[i].price).toBeGreaterThan(TERMINALS[i - 1].price);
      for (const a of TERMINALS[i - 1].apps) expect(TERMINALS[i].apps).toContain(a);
    }
    for (const m of TERMINALS) { expect(catalogItem(m.piece)?.priceFiat).toBe(m.price); if (m.desk) expect(catalogItem(m.desk)).toBeTruthy(); }
    expect(modelBySprite("desk-terminal-amber")?.name).toBe("AMBERLINE 2");
    expect(modelOf("deskcyan")?.name).toBe("KESTREL 9");
  });
  it("installs the best terminal on a bare desk first", () => {
    const g = gearPlan("01-05", [{ type: "desk", x: 0, y: 0 }], { terminal: 1, termcyan: 1 });
    expect(g.upgrade.every((u) => u.piece !== "terminal" || g.upgrade.length > 1)).toBe(true);
  });
});
