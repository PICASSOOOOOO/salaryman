import { describe, expect, it } from "vitest";
import { deedNews, type Deed } from "./deeds";

const H = 3_600_000, now = 10 * 24 * H;
const d = (id: string, kind: Deed["kind"], ago: number, seen: boolean): Deed => ({ id, kind, victimName: "Dax", at: now - ago, seen });

describe("deedNews", () => {
  it("only spreads word once seen or a day old, and leaves out good deeds", () => {
    const n = deedNews([d("a", "theft", H, false), d("b", "assault", 2 * H, true), d("c", "crew", H, true), d("e", "killed", 30 * H, false)], now);
    expect(n.map((x) => x.kind)).toEqual(["assault", "killed"]);
    expect(n[0].story).toBe("People are saying you beat up Dax.");
  });
  it("forgets after three days", () => {
    expect(deedNews([d("a", "killed", 80 * H, true)], now)).toEqual([]);
  });
});
