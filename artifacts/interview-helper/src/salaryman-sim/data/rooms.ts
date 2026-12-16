import { PLATE, hSuiteRects } from "./tower-floors";
import { BACK } from "./core";

/**
 * Every room is its own scene: standing in one, you see that room and nothing past its walls.
 * A room is a rectangle of the shared floor plate (walls included). A doorway shows the room and the walkway in front of it.
 */
export type Room = { id: string; x0: number; x1: number; y0: number; y1: number };

const EDGES = PLATE.upperEdges;

export function roomAt(x: number, y: number, edges: readonly number[] = EDGES): Room {
  const { walkX0, walkX1, width, height, backWall, frontWall, outerX0, backX0, backX1, outerX1 } = PLATE;
  const tx = Math.round(x);
  const ty = Math.round(y);
  const lobby = edges === PLATE.lobbyEdges;
  // suites on an east-west wall: the back corners and the south row
  const h = hSuiteRects(lobby).findIndex((r) => tx >= r.x0 && tx <= r.x1 && ty >= r.y0 && ty <= r.y1);
  if (h >= 0) { const r = hSuiteRects(lobby)[h]; return { id: `h${h}${ty === r.doorY ? "-door" : ""}`, x0: r.x0, x1: r.x1, y0: r.y0, y1: r.y1 }; }
  // the back strip: one room per block, told apart by x; the short corridor is its own room
  if (ty <= backWall && tx >= BACK.x0 && tx <= BACK.x1) return { id: `back${Math.floor(tx / 10)}`, x0: BACK.x0, x1: BACK.x1, y0: 0, y1: backWall };
  if (ty < frontWall && tx >= BACK.x0 && tx <= BACK.x1) return { id: "corridor", x0: BACK.x0, x1: BACK.x1, y0: backWall, y1: frontWall };
  // the cross hall, the main walkway and the south hall are one open space
  const top = edges[0], bottom = edges[edges.length - 1];
  if (ty < top || ty > bottom || (tx > walkX0 && tx < walkX1)) return { id: "walkway", x0: walkX0, x1: walkX1, y0: frontWall, y1: height };
  const west = tx <= walkX0;
  const s = west ? "w" : "e";
  const row = edges.findIndex((e, k) => k < edges.length - 1 && ty >= e && ty <= edges[k + 1]);
  const r0 = row >= 0 ? edges[row] : top, r1 = row >= 0 ? edges[row + 1] : bottom;
  // service walkway between the rows
  if (west ? tx > outerX0 && tx < backX0 : tx > backX1 && tx < outerX1) return { id: `${s}-service`, x0: west ? outerX0 : backX1, x1: west ? backX0 : outerX1, y0: top, y1: bottom };
  const outer = west ? tx <= outerX0 : tx >= outerX1;
  if (outer) return { id: `${s}o${row}${tx === outerX0 || tx === outerX1 ? "-door" : ""}`, x0: west ? 0 : outerX1, x1: west ? outerX0 : width, y0: r0, y1: r1 };
  return { id: `${s}${row}${tx === walkX0 || tx === walkX1 ? "-door" : ""}`, x0: west ? backX0 : walkX1, x1: west ? walkX0 : backX1, y0: r0, y1: r1 };
}

/** Every closed room on the plate (not the walkways): the renderer lays a haze over each one you are not in. */
export function plateRooms(edges: readonly number[] = EDGES): Array<{ x0: number; x1: number; y0: number; y1: number }> {
  const { walkX0, walkX1, width, backWall, frontWall, outerX0, backX0, backX1, outerX1 } = PLATE;
  const out = [{ x0: BACK.x0, x1: BACK.x1, y0: 0, y1: backWall }, { x0: BACK.x0, x1: BACK.x1, y0: backWall, y1: frontWall }];
  for (let k = 0; k < edges.length - 1; k++) {
    const y0 = edges[k], y1 = edges[k + 1];
    out.push({ x0: 0, x1: outerX0, y0, y1 }, { x0: backX0, x1: walkX0, y0, y1 }, { x0: walkX1, x1: backX1, y0, y1 }, { x0: outerX1, x1: width, y0, y1 });
  }
  for (const r of hSuiteRects(edges === PLATE.lobbyEdges)) out.push({ x0: r.x0 - 1, x1: r.x1 + 1, y0: Math.min(r.y0, r.doorY) - (r.doorY < r.y0 ? 0 : 1), y1: Math.max(r.y1, r.doorY) + (r.doorY > r.y1 ? 0 : 1) });
  return out;
}

export const sameRoom = (a: { x: number; y: number }, b: { x: number; y: number }) => roomAt(a.x, a.y).id === roomAt(b.x, b.y).id;
void BACK;
