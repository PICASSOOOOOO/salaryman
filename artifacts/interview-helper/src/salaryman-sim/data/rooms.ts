import { PLATE } from "./tower-floors";

/**
 * Every room is its own scene: standing in one, you see that room and nothing past its walls.
 * A room is a rectangle of the shared floor plate (walls included). Doorways show the room and the span of concourse in front of it.
 */
export type Room = { id: string; x0: number; x1: number; y0: number; y1: number };

const SUITE_WALLS_X = [3, 117, 231, 345, 459];

export function roomAt(x: number, y: number): Room {
  const { northWall, southWall, width, height } = PLATE;
  const tx = Math.round(x);
  const ty = Math.round(y);
  const i = SUITE_WALLS_X.findIndex((w, k) => k < SUITE_WALLS_X.length - 1 && tx >= w && tx <= SUITE_WALLS_X[k + 1]);
  const sx0 = i >= 0 ? SUITE_WALLS_X[i] : 0;
  const sx1 = i >= 0 ? SUITE_WALLS_X[i + 1] : width;
  if (ty < northWall) return { id: `n${i}`, x0: sx0, x1: sx1, y0: 0, y1: northWall };
  if (ty > southWall) return { id: `s${i}`, x0: sx0, x1: sx1, y0: southWall, y1: height };
  if (ty === northWall) return { id: `door-n${i}`, x0: sx0, x1: sx1, y0: 0, y1: southWall };
  if (ty === southWall) return { id: `door-s${i}`, x0: sx0, x1: sx1, y0: northWall, y1: height };
  return { id: "concourse", x0: 0, x1: width, y0: northWall, y1: southWall };
}

export const sameRoom = (a: { x: number; y: number }, b: { x: number; y: number }) => roomAt(a.x, a.y).id === roomAt(b.x, b.y).id;
