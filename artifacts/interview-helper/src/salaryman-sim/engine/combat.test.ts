import { describe, expect, it } from "vitest";
import { createNpc, createPlayer, createWorld } from "./world";
import { loadLobbyFloor } from "../content";
import { WEAPONS, combatTick, strike, weaponFor } from "./combat";

function setup() {
  const world = createWorld(loadLobbyFloor());
  const p = world.entities.get("player-local") ?? createPlayer("player-local", 140, 230);
  world.entities.set(p.id, p);
  p.x = 140; p.y = 230; p.facing = "e";
  const c = createNpc("c", "Agent", "collector", 141, 230, [{ x: 141, y: 230 }]);
  world.entities.set("c", c);
  return { world, p, c };
}

describe("melee", () => {
  it("a punch lands on whoever is in front, and a collector fights back", () => {
    const { world, p, c } = setup();
    const r = strike(world, p, WEAPONS.fists, 3, 0);
    expect(r?.targetId).toBe("c");
    expect(r!.damage).toBeGreaterThanOrEqual(1);
    expect(c.hostileTo).toBe(p.id);
    expect(strike(world, p, WEAPONS.fists)).toBeNull(); // still on cooldown
  });
  it("enough blows knock someone down, and they get back up later", () => {
    const { world, p, c } = setup();
    c.hp = 1;
    expect(strike(world, p, WEAPONS.bat, 0, 0)?.knockedDown).toBe(true);
    expect(c.downTicks).toBeGreaterThan(0);
    c.downTicks = 1;
    combatTick(world, p.id, false);
    expect(c.downTicks).toBe(0);
    expect(c.hp).toBeGreaterThan(0);
  });
  it("a guard takes most of a blow, and held items count as weapons", () => {
    const { world, p, c } = setup();
    c.facing = "w";
    p.guardTicks = 2;
    const r = strike(world, c, WEAPONS.bat, 0, 0);
    expect(r?.blocked).toBe(true);
    expect(r!.damage).toBeLessThan(WEAPONS.bat.damage);
    expect(weaponFor("BAT").id).toBe("bat");
    expect(weaponFor("WATER BOTTLE").id).toBe("fists");
  });
});

describe("NPC swings only land on their foe", () => {
  it("a bodyguard fighting your attacker never hits you", () => {
    const { world, p, c } = setup();
    const g = createNpc("yakuza-bodyguard", "Your Family Man", "visitor", 142, 230, [{ x: 142, y: 230 }]);
    g.hp = 24; g.facing = "w"; world.entities.set(g.id, g);
    c.hostileTo = g.id; g.hostileTo = c.id; c.facing = "w"; // c faces the player, standing between them
    let onPlayer = 0;
    for (let i = 0; i < 3000; i++) { world.tick++; onPlayer += combatTick(world, p.id, false).length; }
    expect(onPlayer).toBe(0);
    expect((c.downTicks ?? 0) > 0 || (g.downTicks ?? 0) > 0 || (c.hp ?? 14) < 14).toBe(true);
  });
});
