import { describe, expect, it } from "vitest";
import { loadLobbyFloor } from "../content";
import { BANK_POSTS, inBank, weaponRule } from "../data/bank-guards";
import { GUN, WEAPONS, clearShot, combatTick, shotOdds, strike } from "./combat";
import { createNpc, createPlayer, createWorld, isWorldWalkable } from "./world";

const scene = (role: "security" | "visitor", gap: number) => {
  const world = createWorld(loadLobbyFloor());
  for (const e of [...world.entities.values()]) world.entities.delete(e.id);
  let at = { x: 0, y: 0 };
  for (let y = 100; y < 180 && !at.x; y++) for (let x = 88; x < 115 && !at.x; x++) if (Array.from({ length: gap + 1 }, (_, d) => isWorldWalkable(world, x + d, y)).every(Boolean)) at = { x, y };
  const me = createPlayer("p", at.x, at.y), g = createNpc("g", "Guard", role, at.x + gap, at.y, [{ x: at.x + gap, y: at.y }]);
  me.facing = "e"; world.entities.set(me.id, me); world.entities.set(g.id, g);
  return { world, me, g };
};

describe("security is armored and armed", () => {
  it("takes far more hits to put down than anyone else", () => {
    const hits = (role: "security" | "visitor") => { const { world, me, g } = scene(role, 1); let n = 0; while (!(g.downTicks ?? 0) && n < 500) { me.attackCooldown = 0; me.comboStep = 0; world.tick += 200; g.staggerTicks = 0; strike(world, me, WEAPONS.bat, 0, 0, (e) => e.id === "g"); n++; } return n; };
    expect(hits("security")).toBeGreaterThan(hits("visitor") * 3);
  });
  it("shoots at a drawn weapon from a distance, after taking aim, and only then", () => {
    const run = (armed: boolean) => { const { world, me, g } = scene("security", 5); me.armed = armed; g.hostileTo = me.id; let shots = 0, first = 0; for (let i = 1; i <= 400; i++) { world.tick++; for (const b of combatTick(world, me.id, false)) if (b.gun) { shots++; first ||= i; } } return { shots, first }; };
    const drawn = run(true);
    expect(drawn.shots).toBeGreaterThan(0); expect(drawn.first).toBeGreaterThanOrEqual(GUN.aim);
    expect(run(false).shots).toBe(0);
  });
  it("a moving target is harder to hit, and a wall stops the shot", () => {
    expect(shotOdds(5, true)).toBeLessThan(shotOdds(5, false));
    const { world } = scene("security", 1);
    expect(clearShot(world, { x: 62, y: 140 }, { x: 90, y: 100 })).toBe(false);
  });
});

describe("Banco Ombra's guards", () => {
  it("stand inside the bank", () => { for (const p of BANK_POSTS) for (const t of p.at) expect(inBank(t.x, t.y)).toBe(true); });
  it("warn once before they act, and forget it when the weapon is away", () => {
    expect(weaponRule(true, 0, 1000)).toBe("warn"); expect(weaponRule(true, 1000, 3000)).toBe("wait"); expect(weaponRule(true, 1000, 9500)).toBe("act"); expect(weaponRule(false, 1000, 9500)).toBe("calm");
  });
});
