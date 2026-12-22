import { describe, expect, it } from "vitest";
import { dress, type Look } from "./wardrobe";
import { ROSTER } from "./roster";
import { PATRONS } from "./patrons";
const base: Look = { suit: 1, shirt: 2, hair: 3, skin: 4, hairStyle: "crop" };
describe("wardrobe", () => {
  it("dresses the same person the same way every time", () => {
    for (const p of PATRONS.slice(0, 50)) expect(dress("visitor", p.id, base)).toEqual(dress("visitor", p.id, base));
  });
  it("nobody in a jacket or a shirt is one color from head to toe", () => {
    for (const p of PATRONS) { const l = dress("visitor", p.id, base); if (!l.skirt) expect(l.pants, p.id).not.toBe(l.suit); }
  });
  it("matches the portrait and keeps the uniform", () => {
    const n = ROSTER[0]; const l = dress("banker", n.id, base);
    expect(l.suit).toBe(1); expect(l.skin).toBe(Number.parseInt(n.face.skin.slice(1), 16));
  });
  it("never re-dresses a player", () => { expect(dress("boy", "remote-x", base)).toBe(base); });
  it("fills a crowd with many outfits", () => {
    expect(new Set(PATRONS.map((p) => { const l = dress("visitor", p.id, base); return `${l.suit}/${l.pants}`; })).size).toBeGreaterThan(18);
  });
});
