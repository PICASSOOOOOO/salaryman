import { PLATE } from "./tower-floors";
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
  // the back strip: one room per block along the back wall is told apart by its x; the corridor is its own room
  if (ty <= backWall) return { id: `back${Math.floor(tx / 20)}`, x0: 0, x1: width, y0: 0, y1: backWall };
  if (ty < frontWall) return { id: "corridor", x0: 0, x1: width, y0: backWall, y1: frontWall };
  // the cross hall along the north and the main walkway are one open space
  if (ty < edges[0] || (tx > walkX0 && tx < walkX1)) return { id: "walkway", x0: walkX0, x1: walkX1, y0: frontWall, y1: height };
  const west = tx <= walkX0;
  const s = west ? "w" : "e";
  const row = edges.findIndex((e, k) => k < edges.length - 1 && ty >= e && ty <= edges[k + 1]);
  const r0 = row >= 0 ? edges[row] : frontWall, r1 = row >= 0 ? edges[row + 1] : height;
  const corner = row === edges.length - 2;
  if (corner) return { id: `${s}${row}${tx === walkX0 || tx === walkX1 ? "-door" : ""}`, x0: west ? 0 : walkX1, x1: west ? walkX0 : width, y0: r0, y1: r1 };
  // service walkway between the rows
  if (west ? tx > outerX0 && tx < backX0 : tx > backX1 && tx < outerX1) return { id: `${s}-service`, x0: west ? outerX0 : backX1, x1: west ? backX0 : outerX1, y0: edges[0], y1: edges[edges.length - 2] };
  const outer = west ? tx <= outerX0 : tx >= outerX1;
  if (outer) return { id: `${s}o${row}${tx === outerX0 || tx === outerX1 ? "-door" : ""}`, x0: west ? 0 : outerX1, x1: west ? outerX0 : width, y0: r0, y1: r1 };
  return { id: `${s}${row}${tx === walkX0 || tx === walkX1 ? "-door" : ""}`, x0: west ? backX0 : walkX1, x1: west ? walkX0 : backX1, y0: r0, y1: r1 };
}

/** Every closed room on the plate (not the walkway): the renderer lays a haze over each one you are not in. */
export function plateRooms(edges: readonly number[] = EDGES): Array<{ x0: number; x1: number; y0: number; y1: number }> {
  const { walkX0, walkX1, width, backWall, frontWall, outerX0, backX0, backX1, outerX1 } = PLATE;
  const out = [{ x0: 0, x1: width, y0: 0, y1: backWall }, { x0: 0, x1: width, y0: backWall, y1: frontWall }];
  const last = edges.length - 2;
  for (let k = 0; k <= last; k++) {
    const y0 = edges[k], y1 = edges[k + 1];
    if (k === last) { out.push({ x0: 0, x1: walkX0, y0, y1 }, { x0: walkX1, x1: width, y0, y1 }); continue; }
    out.push({ x0: 0, x1: outerX0, y0, y1 }, { x0: backX0, x1: walkX0, y0, y1 }, { x0: walkX1, x1: backX1, y0, y1 }, { x0: outerX1, x1: width, y0, y1 });
  }
  out.push({ x0: outerX0, x1: backX0, y0: edges[0], y1: edges[last] }, { x0: backX1, x1: outerX1, y0: edges[0], y1: edges[last] });
  return out;
}

export const sameRoom = (a: { x: number; y: number }, b: { x: number; y: number }) => roomAt(a.x, a.y).id === roomAt(b.x, b.y).id;
void BACK;
