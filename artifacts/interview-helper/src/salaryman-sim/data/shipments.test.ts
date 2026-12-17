import { SIZE as PLATE_SIZE } from "./plate-cuts";
import { describe, expect, it } from "vitest";
import { buildDockFloor, BAYS, DOCK_GATE, SERVICE_EXIT } from "./dock";
import { dockBoard, outsidersAt, taleOf, trucksAt, trucksForHour, visitorsForHour } from "./shipments";
import { loadFloor } from "../engine/world";
import tiles from "./tiles.json";
import type { TileSet } from "../engine/types";

const HOUR = 3_600_000;

describe("B1, the dock", () => {
  it("loads as a floor with the service elevators, a gate and walkable exits", () => {
    const { data } = buildDockFloor();
    const floor = loadFloor(data, tiles as TileSet);
    expect(floor.width).toBe(PLATE_SIZE);
    expect(data.props!.some((p) => p.kind === "service_elevator")).toBe(true);
    expect(data.props!.filter((p) => p.sprite === "dock-gate").length).toBeGreaterThan(0);
    expect(data.rows[SERVICE_EXIT.y][SERVICE_EXIT.x]).not.toBe("#");
    for (const b of BAYS) expect(data.rows[b.y][b.x]).toBe(".");
    expect(DOCK_GATE.y).toBe(PLATE_SIZE - 1);
  });
});

describe("shipments", () => {
  it("never puts two trucks in one bay at once", () => {
    for (let h = 490_000; h < 490_100; h++) {
      const bays = trucksForHour(h).map((t) => t.bay);
      expect(new Set(bays).size).toBe(bays.length);
      for (const t of trucksForHour(h)) expect(t.leave).toBeGreaterThan(t.arrive);
    }
  });
  it("is the same for everyone at the same moment", () => {
    const now = 490_050 * HOUR + 7 * 60_000;
    expect(trucksAt(now).map((t) => t.id)).toEqual(trucksAt(now).map((t) => t.id));
    expect(outsidersAt(now).map((o) => o.id)).toEqual(outsidersAt(now).map((o) => o.id));
  });
  it("brings trucks most hours and visitors by day, and tells tales", () => {
    let trucks = 0, visitors = 0;
    for (let h = 490_000; h < 490_048; h++) { trucks += trucksForHour(h).length; visitors += visitorsForHour(h).length; }
    expect(trucks).toBeGreaterThan(48);
    expect(visitors).toBeGreaterThan(10);
    const o = visitorsForHour(490_018)[0] ?? trucksForHour(490_018)[0].driver;
    expect(taleOf(o)).not.toMatch(/\{from\}/);
  });
  it("shows the board in time order", () => {
    const rows = dockBoard(490_050 * HOUR);
    expect(rows.length).toBeGreaterThan(3);
    for (let i = 1; i < rows.length; i++) expect(rows[i].time).toBeGreaterThanOrEqual(rows[i - 1].time);
  });
});
