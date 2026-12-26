import { describe, expect, it } from "vitest";
import { loadLobbyFloor } from "../content";
import { LOBBY_SHOP_NPCS } from "../data/lobby";
import { lifeSpots, syncTowerLife } from "./life";
import { createWorld } from "./world";

// Dec 27, from a playtest: some thirty people stood on top of each other at the street doors when the game opened
describe("the lobby crowd", () => {
  const open = (at: Date) => { const w = createWorld(loadLobbyFloor()), spots = lifeSpots(w, LOBBY_SHOP_NPCS); syncTowerLife(w, spots, at); return { w, spots }; };
  const people = (w: ReturnType<typeof open>["w"]) => [...w.entities.values()].filter((e) => e.id.startsWith("life:"));
  const near = (w: ReturnType<typeof open>["w"], p: { x: number; y: number }) => people(w).filter((e) => Math.hypot(e.x - p.x, e.y - p.y) < 6).length;
  it("is spread over the shops and lounges when you walk in, at any busy hour", () => {
    for (const h of [9, 13, 18]) {
      const { w, spots } = open(new Date(2026, 11, 23, h, 5));
      expect(people(w).length, `${h}:05`).toBeGreaterThan(40);
      expect(near(w, spots.street), `${h}:05 at the doors`).toBeLessThan(8);
    }
  });
  it("newcomers come through the doors over half an hour, not together", () => {
    const { w, spots } = open(new Date(2026, 11, 23, 12, 50)), had = new Set(people(w).map((e) => e.id)), came: number[] = [];
    for (let m = 0; m <= 30; m += 1) { syncTowerLife(w, spots, new Date(2026, 11, 23, 13, m)); const now = people(w).filter((e) => e.id.startsWith("life:patron-") && !had.has(e.id)); came.push(now.length); now.forEach((e) => had.add(e.id)); }
    expect(came.reduce((a, b) => a + b, 0)).toBeGreaterThan(5);
    expect(Math.max(...came)).toBeLessThan(6);
  });
});
