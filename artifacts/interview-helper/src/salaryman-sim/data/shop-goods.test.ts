import { describe, expect, it } from "vitest";
import { goodsFor } from "./shop-goods";
import { loadLobbyFloor } from "../content";
describe("shops dressed as their trade", () => {
  it("stocks each trade with its own goods", () => {
    expect(goodsFor("Book")).toBe("books"); expect(goodsFor("Shoes")).toBe("shoes"); expect(goodsFor("Third Shift Pharmacy")).toBe("medicine");
    expect(goodsFor("Record")).toBe("records"); expect(goodsFor("Corner Store")).toBe("boxes"); expect(goodsFor("Banco Ombra")).toBe("files");
  });
  it("hangs shelves in every lobby shop and never blocks a tile with them", () => {
    const shelves = loadLobbyFloor().props.filter((p) => p.sprite.startsWith("goods-"));
    expect(shelves.length).toBeGreaterThan(100);
    expect(shelves.every((p) => !p.solid)).toBe(true);
  });
  it("never puts a table on top of something else", () => {
    const ps = loadLobbyFloor().props.filter((p) => p.solid), at = new Map<string, number>();
    for (const p of ps) at.set(`${p.x},${p.y}`, (at.get(`${p.x},${p.y}`) ?? 0) + 1);
    for (const t of ps.filter((p) => p.sprite.startsWith("goodstable"))) expect(at.get(`${t.x},${t.y}`)).toBe(1);
  });
});
