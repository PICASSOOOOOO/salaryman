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
