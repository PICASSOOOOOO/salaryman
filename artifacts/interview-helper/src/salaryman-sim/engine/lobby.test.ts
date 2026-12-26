import { X218, Y218 } from "../data/plate-cuts";
import { describe, expect, it } from "vitest";
import { LOBBY_SPRITES } from "../assets";
import { LOBBY_FLOOR_DATA, LOBBY_LAYOUT, LOBBY_NPCS } from "../data/lobby";
import { TILESET, loadLobbyFloor } from "../content";
import { findPath, npcMovementIntents } from "./nav";
import { step } from "./sim";
import { createNpc, createWorld, isWorldWalkable, loadFloor } from "./world";

describe("Floor 1 lobby runtime", () => {
  it("derives all Tower fixtures and core elements into unique solid objects", () => {
    const floor = loadLobbyFloor();
    const props = floor.props;
    expect(props.map(({ id }) => id)).toEqual(expect.arrayContaining([
      "reception",
      "vehicle-dealership-kiosks",
      "atm",
      "vending-machine",
      "lobby-payphone",
      "E1",
      "E2",
      "E3",
      "E4",
      "E5",
      "E6",
      "service-elevator",
      "stairwell-1",
      "stairwell-2",
      "entrance-door-left",
      "entrance-door-right",
    ]));
    expect(new Set(props.map(({ id }) => id)).size).toBe(props.length);
    expect(props.every(({ sprite }) => Boolean(sprite))).toBe(true);
    expect(props.every(({ sprite, id }) => id.startsWith("floormodel-") || id.startsWith("hoist-") || sprite in LOBBY_SPRITES || sprite === "lamp-lit" || sprite.startsWith("svc-") || sprite === "glass-door-left" || sprite.startsWith("elevator-w-") || sprite.startsWith("shopsign-") || sprite.startsWith("namesign-") || sprite === "countertop" || sprite.startsWith("goods-") || /^(column|fountain|footprint|gardenbed|bench|chess)/.test(sprite) || sprite.startsWith("goodstable-") || sprite === "bed-hostel" || sprite === "stool" || sprite.startsWith("staff-door") || sprite.startsWith("bladesign-") || sprite.startsWith("slidedoor") || sprite === "toilet" || sprite === "sink" || sprite === "briefcase-floor" || sprite === "floorlamp" || sprite === "pendant" || sprite.startsWith("wallart-") || sprite.startsWith("vault-") || sprite === "cell-bars" || /^(rug|paving|planter|inlay|hallsign|curtain|vending-lobby|atm-lobby|payphone-lobby|sofa|chair)-/.test(sprite) || sprite === "cooler" || sprite === "cooler-pay" || sprite === "table-low" || sprite === "reception-desk" || sprite === "crt-tv")).toBe(true);
    expect(props.every(({ x, y }) => x >= 0 && y >= 0 && x < floor.width && y < floor.height)).toBe(true);
    const world = createWorld(floor);
    const elevator = world.props.get("E1")!;
    expect(isWorldWalkable(world, elevator.x, elevator.y, "player-local")).toBe(false);
  });

  it("routes around blocking props and recalculates NPC movement through the A* grid", () => {
    const width = 7;
    const height = 5;
    const rows = Array.from({ length: height }, (_, y) =>
      Array.from({ length: width }, (_, x) => (x === 0 || y === 0 || x === width - 1 || y === height - 1 ? "#" : ".")).join(""),
    );
    const floor = {
      id: "test",
      label: "test",
      spawn: { x: 1, y: 2 },
      rows,
      rooms: [],
      props: [{ id: "pillar", kind: "pillar", sprite: "pillar-test", x: 3, y: 2, solid: true }],
    };
    const runtime = loadFloor(floor, TILESET);
    const world = createWorld(runtime);
    const path = findPath(world, { x: 1, y: 2 }, { x: 5, y: 2 }, "player-local");
    expect(path.length).toBeGreaterThan(4);
    expect(path.some(({ x, y }) => x === 3 && y === 2)).toBe(false);

    const npc = createNpc("visitor", "Visitor", "visitor", 1, 1, [{ x: 5, y: 1 }, { x: 1, y: 1 }]);
    world.entities.set(npc.id, npc);
    expect(npcMovementIntents(world)).toContainEqual({
      type: "move",
      entityId: "visitor",
      dx: 1,
      dy: 0,
    });
  });

  it("spawns the seven lobby roles and opens and closes the entrance doors", () => {
    const world = createWorld(loadLobbyFloor());
    for (const npc of LOBBY_NPCS.filter((n) => n.id !== "lobby-toru")) {
      world.entities.set(npc.id, createNpc(
        npc.id,
        npc.displayName,
        npc.npcRole,
        npc.x,
        npc.y,
        [...npc.waypoints],
      ));
    }
    expect([...world.entities.values()].filter(({ kind }) => kind === "npc")).toHaveLength(7);
    expect([...world.entities.values()].find(({ id }) => id === "player-local")?.character).toBeUndefined();

    const player = world.entities.get("player-local")!;
    player.x = X218(108);
    player.y = LOBBY_LAYOUT.entranceY - 1;
    player.facing = "s";
    // the entrance doors slide open by themselves when you walk up, and close once you walk away
    expect(step(world, [])).toContainEqual({ type: "door-toggled", propId: "entrance-door-left", open: true });
    expect(world.props.get("entrance-door-left")?.solid).toBe(false);
    player.x = X218(109);
    player.y = Y218(200);
    step(world, []);
    expect(world.props.get("entrance-door-left")?.solid).toBe(true);
  });

  it("opens the correct service panel target for lifts and lobby services", () => {
    const world = createWorld(loadLobbyFloor());
    const player = world.entities.get("player-local")!;
    const interactions = [
      { id: "E1", x: LOBBY_LAYOUT.E1.x, y: LOBBY_LAYOUT.E1.y + 1, facing: "n" as const },
      { id: "atm", x: LOBBY_LAYOUT.atm.x, y: LOBBY_LAYOUT.atm.y + 1, facing: "n" as const },
      { id: "vending-machine", x: LOBBY_LAYOUT["vending-machine"].x, y: LOBBY_LAYOUT["vending-machine"].y + 1, facing: "n" as const },
      { id: "lobby-payphone", x: LOBBY_LAYOUT["lobby-payphone"].x, y: LOBBY_LAYOUT["lobby-payphone"].y - 1, facing: "s" as const },
    ];

    for (const target of interactions) {
      player.x = target.x;
      player.y = target.y;
      player.facing = target.facing;
      expect(step(world, [{ type: "interact", entityId: player.id }])).toContainEqual({
        type: "interacted",
        entityId: player.id,
        targetId: target.id,
        targetKind: "prop",
      });
    }
  });

  it("keeps the lobby map and Tower source together", () => {
    expect(LOBBY_FLOOR_DATA.id).toBe("floor-01");
    expect(LOBBY_FLOOR_DATA.rows.every((row) => row.length === LOBBY_FLOOR_DATA.rows[0].length)).toBe(true);
    expect(TILESET["#"].solid).toBe(true);
  });

  it("sitting on a lobby bench is resting, not working", () => {
    const world = createWorld(loadLobbyFloor());
    const player = world.entities.get("player-local")!;
    player.x = X218(89);
    player.y = Y218(109);
    player.facing = "s";
    step(world, [{ type: "interact", entityId: player.id }]);
    expect(player.pose).toBe("sit");
    expect(player.activity).toBe("resting");
    step(world, [{ type: "interact", entityId: player.id }]);
    expect(player.pose).toBe("stand");
  });
});
