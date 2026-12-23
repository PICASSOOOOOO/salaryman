import { describe, expect, it } from "vitest";
import { loadLobbyFloor } from "../content";

import { step } from "./sim";
import { besideFoe, findPath, npcMovementIntents } from "./nav";
import { createNpc, createPlayer, createWorld, isWorldWalkable } from "./world";

describe("someone after you", () => {
  it("finds a way to a player who is standing still", () => {
    const world = createWorld(loadLobbyFloor());
    let at = { x: 0, y: 0 }, from = at;
    for (let y = 100; y < 180 && !at.x; y++) for (let x = 90; x < 115 && !at.x; x++) {
      if ([0, 1, 2, 3, 4, 5, 6].every((d) => isWorldWalkable(world, x + d, y))) { at = { x, y }; from = { x: x + 6, y }; }
    }
    const me = createPlayer("p1", at.x, at.y), foe = createNpc("foe", "A Guard", "visitor", from.x, from.y, [from]);
    world.entities.set(me.id, me); world.entities.set(foe.id, foe);
    expect(findPath(world, foe, me, foe.id)).toHaveLength(0); // never onto the tile you stand on
    const by = besideFoe(world, foe, me)!;
    expect(Math.max(Math.abs(by.at.x - me.x), Math.abs(by.at.y - me.y))).toBe(1);
    expect(by.path.length).toBeGreaterThan(0);
  });
  it("walks up beside whoever stands on the spot it was sent to", () => {
    const world = createWorld(loadLobbyFloor());
    const me = [...world.entities.values()].find((e) => e.kind === "player")!;
    const far = besideFoe(world, { ...me, id: "x", x: me.x + 8, y: me.y } as never, me);
    const start = far?.path[0] ?? { x: me.x + 3, y: me.y };
    const c = createNpc("courier", "A Courier", "visitor", start.x, start.y, [{ x: me.x, y: me.y }]);
    c.pauseTicks = 0; world.entities.set(c.id, c);
    for (let i = 0; i < 600; i++) step(world, npcMovementIntents(world).filter((m) => m.entityId === "courier"));
    expect(Math.max(Math.abs(c.x - me.x), Math.abs(c.y - me.y))).toBe(1);
  });
});
