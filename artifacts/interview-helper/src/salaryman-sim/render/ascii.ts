import { reachableSeat } from "../engine/sim";
import { tileAt } from "../engine/world";
import type { Entity, Tone, World } from "../engine/types";

/** Monochrome phosphor palette: the sim's own look, unlike any other widget. */
export const PALETTE: Record<Tone | "bg" | "player" | "hint", string> = {
  bg: "#000000",
  dim: "#0d3d1a",
  mid: "#2fbf55",
  bright: "#7dff9b",
  player: "#d9ffe2",
  hint: "#a8ffbd",
};

/** Smallest cell before the view stops fitting the whole floor and follows the player. */
export const MIN_CELL_PX = 11;
/** Cells are taller than wide, like a terminal. */
export const CELL_ASPECT = 1.25;

export type View = {
  cellW: number;
  cellH: number;
  /** First visible tile. */
  tileX: number;
  tileY: number;
  /** Pixel offset of tile (tileX, tileY) inside the canvas. */
  offsetX: number;
  offsetY: number;
  cols: number;
  rows: number;
};

/**
 * Scale the floor to the widget: fit it whole if cells stay readable,
 * otherwise keep a readable cell size and center on the focus tile.
 */
export function computeView(
  floorW: number,
  floorH: number,
  pxW: number,
  pxH: number,
  focusX: number,
  focusY: number,
): View {
  const fitW = pxW / floorW;
  const fitH = pxH / (floorH * CELL_ASPECT);
  const cellW = Math.max(MIN_CELL_PX, Math.floor(Math.min(fitW, fitH)));
  const cellH = Math.round(cellW * CELL_ASPECT);
  const cols = Math.min(floorW, Math.ceil(pxW / cellW));
  const rows = Math.min(floorH, Math.ceil(pxH / cellH));

  const axis = (floorSize: number, visible: number, cell: number, px: number, focus: number) => {
    if (floorSize * cell <= px) return { tile: 0, offset: Math.floor((px - floorSize * cell) / 2) };
    const start = Math.min(Math.max(0, focus - Math.floor(visible / 2)), floorSize - visible);
    return { tile: start, offset: 0 };
  };
  const x = axis(floorW, cols, cellW, pxW, focusX);
  const y = axis(floorH, rows, cellH, pxH, focusY);
  return { cellW, cellH, tileX: x.tile, tileY: y.tile, offsetX: x.offset, offsetY: y.offset, cols, rows };
}

export function renderWorld(
  ctx: CanvasRenderingContext2D,
  world: World,
  player: Entity,
  pxW: number,
  pxH: number,
  timeMs: number,
): View {
  const floor = world.floor;
  const view = computeView(floor.width, floor.height, pxW, pxH, player.x, player.y);
  ctx.fillStyle = PALETTE.bg;
  ctx.fillRect(0, 0, pxW, pxH);
  ctx.font = `${Math.round(view.cellH * 0.82)}px "IBM Plex Mono", "Cascadia Mono", Consolas, monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  // Seat the player could take right now pulses: the only interaction hint.
  const hintSeat = player.pose === "stand" ? reachableSeat(world, player) : null;
  const pulse = 0.55 + 0.45 * Math.sin(timeMs / 180);

  for (let ty = view.tileY; ty < view.tileY + view.rows; ty += 1) {
    for (let tx = view.tileX; tx < view.tileX + view.cols; tx += 1) {
      const tile = tileAt(floor, tx, ty);
      if (!tile) continue;
      const cx = view.offsetX + (tx - view.tileX) * view.cellW + view.cellW / 2;
      const cy = view.offsetY + (ty - view.tileY) * view.cellH + view.cellH / 2;
      if (tx === player.x && ty === player.y) continue;
      if (hintSeat && hintSeat.x === tx && hintSeat.y === ty) {
        ctx.globalAlpha = pulse;
        ctx.fillStyle = PALETTE.hint;
      } else {
        ctx.globalAlpha = 1;
        ctx.fillStyle = PALETTE[tile.tone];
      }
      ctx.fillText(tile.glyph, cx, cy);
    }
  }
  ctx.globalAlpha = 1;

  for (const entity of world.entities.values()) {
    const sx = entity.x - view.tileX;
    const sy = entity.y - view.tileY;
    if (sx < 0 || sy < 0 || sx >= view.cols || sy >= view.rows) continue;
    const cx = view.offsetX + sx * view.cellW + view.cellW / 2;
    const cy = view.offsetY + sy * view.cellH + view.cellH / 2;
    if (entity.pose === "sit") {
      // Seated: inverse cell, like a cursor parked at a terminal.
      ctx.fillStyle = PALETTE.mid;
      ctx.fillRect(cx - view.cellW / 2, cy - view.cellH / 2, view.cellW, view.cellH);
      ctx.fillStyle = PALETTE.bg;
    } else {
      ctx.shadowColor = PALETTE.bright;
      ctx.shadowBlur = view.cellW * 0.6;
      ctx.fillStyle = PALETTE.player;
    }
    ctx.fillText("@", cx, cy);
    ctx.shadowBlur = 0;
  }
  return view;
}
