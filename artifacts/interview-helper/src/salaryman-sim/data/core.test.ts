import { describe, expect, it } from "vitest";
import { ARRIVAL, CORE_BLOCKS, LIFT_LOBBY, coreAreaTiles } from "./core";
import { PLATE, makePlateRows } from "./tower-floors";

describe("building core", () => {
  const rows = makePlateRows();
  it("has six lifts, a service lift, two stairwells, restrooms, storage and both risers", () => {
    const kinds = CORE_BLOCKS.map((b) => b.kind);
    expect(kinds.filter((k) => k === "elevator")).toHaveLength(6);
    for (const k of ["service_elevator", "stairwell", "restroom", "storage", "power_riser", "water_riser"]) expect(kinds).toContain(k);
    expect(CORE_BLOCKS.filter((b) => b.side === "n" && b.kind === "elevator")).toHaveLength(3);
    expect(CORE_BLOCKS.filter((b) => b.side === "s" && b.kind === "elevator")).toHaveLength(3);
  });
  it("blocks sit inside the hall and are centred on the plate", () => {
    for (const b of CORE_BLOCKS) { expect(b.y0).toBeGreaterThanOrEqual(PLATE.northWall); expect(b.y1).toBeLessThanOrEqual(PLATE.southWall); }
    const x0 = Math.min(...CORE_BLOCKS.map((b) => b.x0)), x1 = Math.max(...CORE_BLOCKS.map((b) => b.x1));
    expect(Math.abs((x0 + x1) / 2 - PLATE.width / 2)).toBeLessThanOrEqual(1);
    expect(coreAreaTiles()).toBeGreaterThan(0);
  });
  it("walls are real tiles; the lift lobby between the banks stays open", () => {
    for (const b of CORE_BLOCKS) expect(rows[b.y0][b.x0]).toBe("#");
    for (let y = LIFT_LOBBY.y0; y <= LIFT_LOBBY.y1; y++) for (let x = LIFT_LOBBY.x0; x <= LIFT_LOBBY.x1; x++) expect(rows[y][x]).not.toBe("#");
  });
  it("from where you step out of a lift you can reach every shop door, east and west", () => {
    const seen = new Set<string>();
    const q: Array<[number, number]> = [[ARRIVAL.lift.x, ARRIVAL.lift.y]];
    while (q.length) {
      const [x, y] = q.pop()!;
      const key = `${x},${y}`;
      if (seen.has(key) || rows[y]?.[x] === undefined || rows[y][x] === "#" || rows[y][x] === "R") continue;
      seen.add(key);
      q.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
    for (const dx of PLATE.doorX) { expect(seen.has(`${dx},${PLATE.northWall}`)).toBe(true); expect(seen.has(`${dx},${PLATE.southWall}`)).toBe(true); }
  });
});
