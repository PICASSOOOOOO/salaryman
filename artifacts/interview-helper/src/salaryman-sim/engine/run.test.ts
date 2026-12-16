import { describe, expect, it } from "vitest";
import { loadLobbyFloor } from "../content";
import { InputState } from "./input";
import { step } from "./sim";
import { createWorld } from "./world";

function distance(run: boolean) {
  const world = createWorld(loadLobbyFloor());
  const p = world.entities.get("player-local")!;
  p.x = 20; p.y = 24;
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
