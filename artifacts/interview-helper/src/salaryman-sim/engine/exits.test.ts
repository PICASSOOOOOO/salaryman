import { describe, expect, it } from "vitest";
import { LOBBY_SHOP_NPCS } from "../data/lobby";
import { loadLobbyFloor } from "../content";
import { findPath } from "./nav";
import { createNpc, createWorld } from "./world";

// user, Dec 17: "I can't leave the clinic because someone is blocking"; "staff should not block back rooms"
describe("exits", () => {
  it("you can walk from the clinic's recovery bed out to the street with every keeper at their post", () => {
    const floor = loadLobbyFloor();
    const world = createWorld(floor);
    for (const n of LOBBY_SHOP_NPCS) world.entities.set(n.id, createNpc(n.id, n.displayName, "visitor", n.x, n.y, [{ x: n.x, y: n.y }]));
    const bed = [...world.props.values()].find((p) => p.id === "bed-clinic-lobby")!;
    const me = world.entities.get("player-local")!;
    me.x = bed.x; me.y = bed.y;
    const path = findPath(world, { x: bed.x, y: bed.y }, { x: Math.floor(floor.width / 2), y: floor.height - 3 }, "player-local");
    expect(path.length).toBeGreaterThan(10);
  });
});
