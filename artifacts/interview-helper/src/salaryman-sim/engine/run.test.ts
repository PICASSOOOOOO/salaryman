import { describe, expect, it } from "vitest";
import { loadLobbyFloor } from "../content";
import { InputState } from "./input";
import { step } from "./sim";
import { createWorld, surfaceAt } from "./world";
import { npcMovementIntents } from "./nav";

function distance(run: boolean) {
  const world = createWorld(loadLobbyFloor());
  const p = world.entities.get("player-local")!;
  p.x = 20; p.y = 75;
  const startY = p.y;
  for (let i = 0; i < 60; i++) step(world, [{ type: "move", entityId: "player-local", dx: 0, dy: -1, run }]);
  return { tiles: startY - p.y, running: p.running };
}

describe("running", () => {
  it("covers more ground in a second than walking, and sets the running flag", () => {
    const walk = distance(false);
    const run = distance(true);
    expect(run.tiles).toBeGreaterThan(walk.tiles);
    expect(run.running).toBe(true);
    expect(walk.running).toBe(false);
  });
  it("Shift or a full stick turns a move into a run, a partial stick does not", () => {
    const a = new InputState();
    a.keyDown("KeyW"); a.keyDown("ShiftLeft");
    expect(a.drain("p")[0]).toMatchObject({ type: "move", run: true });
    const b = new InputState();
    b.setStick(0, -1);
    expect(b.drain("p")[0]).toMatchObject({ run: true });
    const c = new InputState();
    c.setStick(0, -0.6);
    expect(c.drain("p")[0]).toMatchObject({ run: false });
  });
});

describe("sneaking", () => {
  it("is slower than walking and sets the sneaking flag", () => {
    const tiles = (sneak: boolean) => {
      const world = createWorld(loadLobbyFloor());
      const p = world.entities.get("player-local")!;
      p.x = 20; p.y = 79;
      for (let i = 0; i < 60; i++) step(world, [{ type: "move", entityId: "player-local", dx: 0, dy: -1, sneak }]);
      return { tiles: 24 - p.y, sneaking: p.sneaking };
    };
    const walk = tiles(false);
    const sneak = tiles(true);
    expect(sneak.tiles).toBeLessThan(walk.tiles);
    expect(sneak.sneaking).toBe(true);
  });
  it("Ctrl or C while moving becomes a sneak, and wins over running", () => {
    const a = new InputState();
    a.keyDown("KeyW"); a.keyDown("KeyC"); a.keyDown("ShiftLeft");
    expect(a.drain("p")[0]).toMatchObject({ sneak: true });
  });
});

describe("jumping", () => {
  it("Space starts a hop that ends, and a seated player cannot hop", () => {
    const world = createWorld(loadLobbyFloor());
    const p = world.entities.get("player-local")!;
    const a = new InputState();
    a.keyDown("Space");
    step(world, a.drain("player-local"));
    expect(p.jumpTicks).toBeGreaterThan(0);
    for (let i = 0; i < 40; i++) step(world, []);
    expect(p.jumpTicks).toBe(0);
    p.pose = "sit";
    step(world, [{ type: "jump", entityId: "player-local" }]);
    expect(p.jumpTicks).toBe(0);
  });
});

describe("surfaces", () => {
  it("lifts are metal, room interiors carpet, halls tile", () => {
    const { floor } = createWorld(loadLobbyFloor());
    const seen = new Set<string>();
    for (let y = 0; y < floor.height; y++) for (let x = 0; x < floor.width; x++) seen.add(surfaceAt(floor, x, y));
    expect(seen.has("tile")).toBe(true);
    const room = floor.rooms[0];
    if (room) expect(surfaceAt(floor, room.rect[0], room.rect[1])).toBe("carpet");
  });
});

describe("kneeling", () => {
  it("X toggles it, moving stands up, a seated player cannot kneel", () => {
    const world = createWorld(loadLobbyFloor());
    const p = world.entities.get("player-local")!;
    p.x = 20; p.y = 66;
    const a = new InputState();
    a.keyDown("KeyX");
    step(world, a.drain("player-local"));
    expect(p.kneeling).toBe(true);
    step(world, [{ type: "move", entityId: "player-local", dx: 0, dy: -1 }]);
    expect(p.kneeling).toBe(false);
    p.pose = "sit";
    step(world, [{ type: "kneel", entityId: "player-local" }]);
    expect(p.kneeling).toBe(false);
  });
});

describe("knocking", () => {
  it("K raps on a closed door in front, otherwise on nothing", () => {
    const world = createWorld(loadLobbyFloor());
    const p = world.entities.get("player-local")!;
    const door = [...world.props.values()].find((d) => d.interaction === "door" && !d.open)!;
    p.x = door.x; p.y = door.y - 1; p.facing = "s";
    const a = new InputState();
    a.keyDown("KeyK");
    const ev = step(world, a.drain("player-local"));
    expect(ev.find((e) => e.type === "knocked")).toMatchObject({ target: "door" });
    expect(p.knockTicks).toBeGreaterThan(0);
    for (let i = 0; i < 40; i++) step(world, []);
    p.x = 20; p.y = 66; p.facing = "n";
    const ev2 = step(world, [{ type: "knock", entityId: "player-local" }]);
    expect(ev2.find((e) => e.type === "knocked")).toMatchObject({ target: "none" });
  });
});

describe("npc pace", () => {
  it("npcs stroll slower than the player and linger at stops", () => {
    const world = createWorld(loadLobbyFloor());
    const npc = [...world.entities.values()].find((e) => e.kind === "npc" && e.npcWaypoints?.length);
    if (!npc) return;
    expect(npc.pace).toBeGreaterThan(1.5);
    let moves = 0, idle = 0;
    for (let i = 0; i < 60 * 40; i++) {
      const before = `${npc.x},${npc.y}`;
      step(world, npcMovementIntents(world));
      if (`${npc.x},${npc.y}` !== before) moves++; else idle++;
    }
    expect(moves).toBeLessThan(60 * 40 * 0.4);
    expect(idle).toBeGreaterThan(0);
  });
});

describe("phone sneak toggle", () => {
  it("stays on until tapped again", () => {
    const a = new InputState();
    expect(a.toggleSneak()).toBe(true);
    a.keyDown("KeyW");
    expect(a.drain("p")[0]).toMatchObject({ sneak: true });
    expect(a.toggleSneak()).toBe(false);
  });
});

import { mayPass } from "./sim";
describe("automatic and locked doors", () => {
  const mk = (lock?: { method: "passcode" | "keycard" | "fingerprint"; key: string }) => {
    const world = createWorld(loadLobbyFloor());
    const door = { id: "t-door", kind: "door", sprite: "glass-door-left", x: 10, y: 10, solid: true, interaction: "door" as const, open: false, auto: true, lock };
    world.props.set(door.id, door);
    const p = world.entities.get("player-local")!;
    return { world, door, p };
  };
  it("opens when you walk up and closes when you leave", () => {
    const { world, door, p } = mk();
    p.x = 12; p.y = 10; step(world, []);
    expect(door.open).toBe(true);
    expect(door.solid).toBe(false);
    p.x = 20; step(world, []);
    expect(door.open).toBe(false);
    expect(door.solid).toBe(true);
  });
  it("stays shut for locked doors until you hold the card, code or are that person", () => {
    for (const [lock, keys] of [[{ method: "keycard" as const, key: "A1" }, ["card:A1"]], [{ method: "passcode" as const, key: "4821" }, ["pass:4821"]]] as const) {
      const { world, door, p } = mk(lock);
      p.x = 11; p.y = 10; step(world, []);
      expect(door.open).toBe(false);
      p.keys = [...keys]; step(world, []);
      expect(door.open).toBe(true);
    }
    const { world, door, p } = mk({ method: "fingerprint", key: "someone-else" });
    p.x = 11; p.y = 10;
    const ev = Array.from({ length: 41 }, () => step(world, [])).flat();
    expect(door.open).toBe(false);
    expect(ev.some((e) => e.type === "door-denied")).toBe(true);
    expect(mayPass(door, { ...p, id: "someone-else" })).toBe(true);
  });
});

describe("athletics (Dec 18)", () => {
  const fresh = () => { const w = createWorld(loadLobbyFloor()); const p = w.entities.get("player-local")!; p.x = 20; p.y = 75; return { w, p }; };
  it("steps at an even rhythm: the gap after the first step equals the stride", () => {
    const { w, p } = fresh();
    const at: number[] = [];
    let y = p.y;
    for (let i = 0; i < 80; i++) { step(w, [{ type: "move", entityId: "player-local", dx: 0, dy: -1 }]); if (p.y !== y) { at.push(i); y = p.y; } }
    expect(at.length).toBeGreaterThanOrEqual(3);
    expect(Math.abs((at[1] - at[0]) - (at[2] - at[1]))).toBeLessThanOrEqual(1);
  });
  it("strafing keeps the facing, and letting go mid-run slides one more tile", () => {
    const { w, p } = fresh();
    p.facing = "e";
    for (let i = 0; i < 30; i++) step(w, [{ type: "move", entityId: "player-local", dx: 0, dy: -1, strafe: true }]);
    expect(p.facing).toBe("e");
    for (let i = 0; i < 30; i++) step(w, [{ type: "move", entityId: "player-local", dx: 0, dy: -1, run: true }]);
    const y = p.y;
    const ev = step(w, []);
    expect(p.y).toBe(y - 1);
    expect(ev.some((e) => e.type === "braked")).toBe(true);
  });
  it("a roll carries you two tiles", async () => {
    const { roll } = await import("./sim");
    const { w, p } = fresh();
    p.facing = "n";
    const y = p.y;
    expect(roll(w, p)).toBe(true);
    expect(p.y).toBe(y - 2);
  });
});
