import { describe, expect, it } from "vitest";
import { planPieces } from "./suite-plans";
import { privateRooms } from "./privacy";
import type { Piece } from "./build";

describe("private rooms", () => {
  it("offices come frosted, and each fog covers a room smaller than the suite", () => {
    for (const slot of ["03-02", "03-05"]) {
      const pieces: Piece[] = planPieces(slot, "executive").map((p, i) => ({ id: `b${i}`, ...p }));
      expect(pieces.some((p) => p.plate === "CEO · OWNER" && p.priv)).toBe(true);
      const rooms = privateRooms(slot, pieces);
      expect(rooms.length).toBeGreaterThan(0);
      const ceo = pieces.find((p) => p.plate === "CEO · OWNER")!;
      expect(rooms.some((r) => Math.abs(ceo.x - (r.x0 + r.x1) / 2) <= (r.x1 - r.x0) / 2 + 1 && Math.abs(ceo.y - (r.y0 + r.y1) / 2) <= (r.y1 - r.y0) / 2 + 1)).toBe(true);
    }
  });
  it("a cleared door fogs nothing", () => {
    const pieces: Piece[] = planPieces("03-02", "executive").map((p, i) => ({ id: `b${i}`, ...p, priv: false }));
    expect(privateRooms("03-02", pieces)).toEqual([]);
  });
});
