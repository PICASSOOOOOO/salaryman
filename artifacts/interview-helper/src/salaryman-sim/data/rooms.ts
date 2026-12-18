import { MID_HALL, PLATE, frontAtY, frontX, hSuiteRects, rowsOf, splitX } from "./tower-floors";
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
  const fw = frontAtY(ty, true, edges) ?? walkX0, fe = frontAtY(ty, false, edges) ?? walkX1;
  if (ty < top || ty > bottom || (ty > MID_HALL[0] && ty < MID_HALL[1]) || (tx > fw && tx < fe)) return { id: "walkway", x0: walkX0, x1: walkX1, y0: frontWall, y1: height };
  const west = tx <= fw;
  const s = west ? "w" : "e";
  const rows = rowsOf(edges);
  const row = rows.findIndex(([a, b]) => ty >= a && ty <= b);
  const r0 = row >= 0 ? rows[row][0] : top, r1 = row >= 0 ? rows[row][1] : bottom;
  // service walkway between the rows
  if (west ? tx > outerX0 && tx < backX0 : tx > backX1 && tx < outerX1) return { id: `${s}-service`, x0: west ? outerX0 : backX1, x1: west ? backX0 : outerX1, y0: top, y1: bottom };
  const outer = west ? tx <= outerX0 : tx >= outerX1;
  // a split row: the back half is its own room
  const m = row >= 0 ? splitX(row, west, outer) : null;
  if (m !== null && (west ? tx < m : tx > m)) {
    if (outer) return { id: `${s}ob${row}`, x0: west ? 0 : m, x1: west ? m : width, y0: r0, y1: r1 };
    return { id: `${s}b${row}${tx === backX0 || tx === backX1 ? "-door" : ""}`, x0: west ? backX0 : m, x1: west ? m : backX1, y0: r0, y1: r1 };
  }
  if (outer) return { id: `${s}o${row}${tx === outerX0 || tx === outerX1 ? "-door" : ""}`, x0: west ? (m ?? 0) : outerX1, x1: west ? outerX0 : (m ?? width), y0: r0, y1: r1 };
  if (m !== null) return { id: `${s}${row}${tx === fw || tx === fe ? "-door" : ""}`, x0: west ? m : fe, x1: west ? fw : m, y0: r0, y1: r1 };
  return { id: `${s}${row}${tx === fw || tx === fe ? "-door" : ""}`, x0: west ? backX0 : fe, x1: west ? fw : backX1, y0: r0, y1: r1 };
}

/** Every closed room on the plate (not the walkways): the renderer lays a haze over each one you are not in. */
export function plateRooms(edges: readonly number[] = EDGES): Array<{ x0: number; x1: number; y0: number; y1: number }> {
  const { width, backWall, frontWall, outerX0, backX0, backX1, outerX1 } = PLATE;
  const out = [{ x0: BACK.x0, x1: BACK.x1, y0: 0, y1: backWall }, { x0: BACK.x0, x1: BACK.x1, y0: backWall, y1: frontWall }];
  for (const [k, [y0, y1]] of rowsOf(edges).entries()) {
    const mo = splitX(k, true, true), mi = splitX(k, true, false), eo = splitX(k, false, true), ei = splitX(k, false, false);
    if (mo === null || mi === null || eo === null || ei === null) out.push({ x0: 0, x1: outerX0, y0, y1 }, { x0: backX0, x1: frontX(k, true), y0, y1 }, { x0: frontX(k, false), x1: backX1, y0, y1 }, { x0: outerX1, x1: width, y0, y1 });
    else out.push({ x0: 0, x1: mo, y0, y1 }, { x0: mo, x1: outerX0, y0, y1 }, { x0: backX0, x1: mi, y0, y1 }, { x0: mi, x1: frontX(k, true), y0, y1 }, { x0: frontX(k, false), x1: ei, y0, y1 }, { x0: ei, x1: backX1, y0, y1 }, { x0: outerX1, x1: eo, y0, y1 }, { x0: eo, x1: width, y0, y1 });
  }
  for (const r of hSuiteRects(edges === PLATE.lobbyEdges)) out.push({ x0: r.x0 - 1, x1: r.x1 + 1, y0: Math.min(r.y0, r.doorY) - (r.doorY < r.y0 ? 0 : 1), y1: Math.max(r.y1, r.doorY) + (r.doorY > r.y1 ? 0 : 1) });
  return out;
}

export const sameRoom = (a: { x: number; y: number }, b: { x: number; y: number }) => roomAt(a.x, a.y).id === roomAt(b.x, b.y).id;
void BACK;

/** How a sound carries between two spots (user, Dec 16, Metal Gear Solid in mind): clear in the same room, nearly
 * clear through an open doorway, softened through a shop's glass front, muffled through a solid wall. */
export type Path = "same" | "open" | "glass" | "wall";
const base = (id: string) => id.replace(/-door$/, "");
const hall = (id: string) => id === "walkway" || /^[we]-service$/.test(id);
export function soundPath(a: { x: number; y: number }, b: { x: number; y: number }, edges: readonly number[] = EDGES): Path {
  const ra = roomAt(a.x, a.y, edges).id, rb = roomAt(b.x, b.y, edges).id;
  if (base(ra) === base(rb)) return "same";
  // standing in a doorway, the hall it opens onto is open to you
  if ((ra.endsWith("-door") && hall(rb)) || (rb.endsWith("-door") && hall(ra))) return "open";
  // the inner suites face the main walkway through their glass fronts
  const inner = /^[we]\d+$/;
  if ((ra === "walkway" && inner.test(base(rb))) || (rb === "walkway" && inner.test(base(ra)))) return "glass";
  return "wall";
}
/** Loudness and muffle for each path: [volume factor, muffle 0..1]. */
export const PATH_SOUND: Record<Path, readonly [number, number]> = { same: [1, 0], open: [0.8, 0.15], glass: [0.6, 0.4], wall: [0.35, 0.8] };
