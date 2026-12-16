import { describe, expect, it } from "vitest";
import { EMPTY_FILE, pointsAvailable, spendFolder, spendStat, withFile } from "./skills";
const base = { attack: 1, defense: 1, stealth: 2, energy: 2, tech: 2, hands: 2, brains: 3 };
describe("skill points", () => {
  it("one point per level past 1", () => { expect(pointsAvailable(2, EMPTY_FILE)).toBe(1); expect(pointsAvailable(1, EMPTY_FILE)).toBe(0); });
  it("spends into a stat or a folder, never past what you have", () => {
    const a = spendStat(EMPTY_FILE, "tech", base, 2)!;
    expect(withFile(base, a).tech).toBe(3);
    expect(spendFolder(a, "Technology", 2)).toBeNull();
    expect(spendFolder(a, "Technology", 3)!.folders.Technology).toBe(1);
  });
});
