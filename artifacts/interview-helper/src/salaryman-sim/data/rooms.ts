import { PLATE } from "./tower-floors";
import { BACK } from "./core";

/**
 * Every room is its own scene: standing in one, you see that room and nothing past its walls.
 * A room is a rectangle of the shared floor plate (walls included). A doorway shows the room and the walkway in front of it.
 */
export type Room = { id: string; x0: number; x1: number; y0: number; y1: number };

const EDGES = PLATE.upperEdges;

export function roomAt(x: number, y: number, edges: readonly number[] = EDGES): Room {
  const { walkX0, walkX1, width, height, backWall, frontWall } = PLATE;
  const tx = Math.round(x);
  const ty = Math.round(y);
  // the back strip: one room per block along the back wall is told apart by its x; the corridor is its own room
  if (ty <= backWall) return { id: `back${Math.floor(tx / 20)}`, x0: 0, x1: width, y0: 0, y1: backWall };
  if (ty < frontWall) return { id: "corridor", x0: 0, x1: width, y0: backWall, y1: frontWall };
  const showRow = edges === PLATE.lobbyEdges && ty >= edges[edges.length - 2];
  const wx0 = showRow ? PLATE.showX0 : walkX0, wx1 = showRow ? PLATE.showX1 : walkX1;
  if (tx > wx0 && tx < wx1) return { id: "walkway", x0: walkX0, x1: walkX1, y0: frontWall, y1: height };
  const west = tx <= wx0;
  const row = edges.findIndex((e, k) => k < edges.length - 1 && ty >= e && ty <= edges[k + 1]);
  const r0 = row >= 0 ? edges[row] : frontWall, r1 = row >= 0 ? edges[row + 1] : height;
  const door = tx === wx0 || tx === wx1;
  return { id: `${west ? "w" : "e"}${row}${door ? "-door" : ""}`, x0: west ? 0 : wx1, x1: west ? wx0 : width, y0: r0, y1: r1 };
}

export const sameRoom = (a: { x: number; y: number }, b: { x: number; y: number }) => roomAt(a.x, a.y).id === roomAt(b.x, b.y).id;
void BACK;
