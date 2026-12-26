import { describe, expect, it } from "vitest";
import { LETTERS, NAME, skyAt } from "./title-art";

describe("the opening picture", () => {
  it("follows the player's clock", () => { expect([3, 6, 9, 16, 18, 19, 23].map(skyAt)).toEqual(["night", "dusk", "day", "day", "dusk", "night", "night"]); });
  it("has a whole letter for every letter of the sign", () => { for (const c of NAME) { expect(LETTERS[c]).toHaveLength(7); for (const row of LETTERS[c]) expect(row).toMatch(/^[#.]{7}$/); } });
});
