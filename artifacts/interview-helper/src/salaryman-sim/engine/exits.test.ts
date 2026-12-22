import { describe, expect, it } from "vitest";
import { LOBBY_SHOP_NPCS } from "../data/lobby";
import { loadLobbyFloor } from "../content";
import { SERVICE_EXIT } from "../data/dock";
import { SERVICE_KEY, serviceRoom } from "../data/service-rooms";
import { loadTowerFloor } from "../content";
import { findPath, npcMovementIntents } from "./nav";
import { step } from "./sim";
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
  it("someone with the right card walks through a locked door, and nobody without it plans to", () => {
    const world = createWorld(loadTowerFloor("02").floor), r = serviceRoom("storage");
    const n = createNpc("held-x", "X", "visitor", r.doorX, r.doorY + 3, [{ x: r.doorX, y: r.y0 + 3 }]);
    world.entities.set(n.id, n);
    const room = { x: r.doorX, y: r.y0 + 3 };
    expect(findPath(world, n, room, n.id)).toEqual([]);
    n.keys = [SERVICE_KEY];
    expect(findPath(world, n, room, n.id).length).toBeGreaterThan(3);
    // and really gets out again, on foot
    n.keys = []; n.x = room.x; n.y = room.y; n.npcWaypoints = [{ ...SERVICE_EXIT }]; n.npcWaypointIndex = 0; n.leaveAtEnd = true;
    let out = false;
    for (let i = 0; i < 6000 && world.entities.has(n.id); i++) { step(world, npcMovementIntents(world)); if (n.y > r.doorY + 1 && Math.abs(n.x - SERVICE_EXIT.x) < 3) out = true; }
    expect(out).toBe(true);
    expect(world.entities.has(n.id)).toBe(false);
  });
});
