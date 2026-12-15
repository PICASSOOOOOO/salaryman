import { reachableSeat } from "../engine/sim";
import { tileAt } from "../engine/world";
import type { Entity, Tone, World } from "../engine/types";
import { ASCII_INK, LOBBY_SPRITES } from "../assets";
import type { AsciiSprite, LobbySpriteKey } from "../assets";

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

export type LobbyPoint = { x: number; y: number };

/** The lobby uses a 3/4 diamond projection; coordinates remain engine tile coordinates. */
export function projectLobbyPoint(
  point: LobbyPoint,
  originX: number,
  originY: number,
  tileW: number,
  tileH: number,
): LobbyPoint {
  return {
    x: originX + (point.x - point.y) * tileW * 0.5,
    y: originY + (point.x + point.y) * tileH * 0.5,
  };
}

export function drawLobbyGrid(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  floorWidth: number,
  floorHeight: number,
  focus: LobbyPoint,
  tileW: number,
  tileH: number,
  floorRows: readonly string[] = [],
  clearBackground = true,
): LobbyPoint {
  const centerX = width / 2;
  const centerY = height / 2;
  const focusProjected = projectLobbyPoint(focus, 0, 0, tileW, tileH);
  const originX = centerX - focusProjected.x;
  const originY = centerY - focusProjected.y;

  if (clearBackground) {
    ctx.fillStyle = "#03080a";
    ctx.fillRect(0, 0, width, height);
  }
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `600 ${Math.max(5, tileW * 0.29)}px "IBM Plex Mono", monospace`;
  for (let ty = 0; ty < Math.min(floorRows.length, 160); ty += 1) {
    const row = floorRows[ty] ?? "";
    for (let tx = 0; tx < Math.min(row.length, 160); tx += 1) {
      const glyph = row[tx];
      if (glyph === " " || glyph === "\t") continue;
      const p = projectLobbyPoint({ x: tx + 0.5, y: ty + 0.5 }, originX, originY, tileW, tileH);
      if (p.x < -tileW || p.x > width + tileW || p.y < -tileH || p.y > height + tileH) continue;
      ctx.fillStyle =
        glyph === "#" || glyph === "W"
          ? "rgba(91, 171, 169, 0.34)"
          : glyph === "."
            ? "rgba(54, 116, 77, 0.3)"
            : "rgba(77, 154, 102, 0.38)";
      ctx.fillText(glyph, p.x, p.y);
    }
  }
  ctx.restore();
  ctx.save();
  ctx.lineWidth = Math.max(0.55, tileW * 0.018);
  ctx.strokeStyle = "rgba(46, 156, 76, 0.15)";
  ctx.beginPath();
  for (let y = 0; y <= floorHeight; y += 1) {
    for (let x = 0; x <= floorWidth; x += 1) {
      const p = projectLobbyPoint({ x, y }, originX, originY, tileW, tileH);
      if (x < floorWidth) {
        const right = projectLobbyPoint({ x: x + 1, y }, originX, originY, tileW, tileH);
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(right.x, right.y);
      }
      if (y < floorHeight) {
        const down = projectLobbyPoint({ x, y: y + 1 }, originX, originY, tileW, tileH);
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(down.x, down.y);
      }
    }
  }
  ctx.stroke();
  ctx.restore();
  return { x: originX, y: originY };
}

export function drawLobbySprite(
  ctx: CanvasRenderingContext2D,
  sprite: AsciiSprite,
  x: number,
  y: number,
  cellW: number,
  cellH: number,
  opts: { alpha?: number; shadow?: boolean } = {},
): void {
  const maxWidth = Math.max(0, ...sprite.map((row) => row.length));
  const fontSize = Math.max(5, Math.min(cellW * 0.94, cellH * 0.84));
  ctx.save();
  ctx.globalAlpha = opts.alpha ?? 1;
  ctx.font = `600 ${fontSize}px "IBM Plex Mono", "Cascadia Mono", monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (opts.shadow) {
    ctx.fillStyle = "rgba(0, 0, 0, 0.9)";
    ctx.beginPath();
    ctx.ellipse(x, y + cellH * 2.15, maxWidth * cellW * 0.42, cellH * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  const startX = x - ((maxWidth - 1) * cellW) / 2;
  const startY = y - ((sprite.length - 1) * cellH) / 2;
  sprite.forEach((row, rowIndex) => {
    for (let col = 0; col < row.length; col += 1) {
      const glyph = row[col];
      if (glyph === " ") continue;
      ctx.fillStyle = ASCII_INK[glyph] ?? "#57c970";
      ctx.fillText(glyph, startX + col * cellW, startY + rowIndex * cellH);
    }
  });
  ctx.restore();
}

export function getLobbySprite(key: string): AsciiSprite | undefined {
  return Object.prototype.hasOwnProperty.call(LOBBY_SPRITES, key)
    ? LOBBY_SPRITES[key as LobbySpriteKey]
    : undefined;
}

export function drawLobbyActor(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cellW: number,
  cellH: number,
  timeMs: number,
  options: { identity?: "boy" | "girl"; npc?: boolean; kind?: string; walking?: boolean } = {},
): void {
  const moving = options.walking ?? !options.npc;
  const cycle = timeMs / 190;
  const armL = moving && Math.sin(cycle) > 0.24;
  const armR = moving && Math.sin(cycle + Math.PI) > 0.24;
  const legPhase = Math.sin(cycle + 0.6);
  const pixelW = cellW * 0.12;
  const pixelH = cellH * 0.2;
  const head = options.npc
    ? "npcHead"
    : options.identity === "girl"
      ? "personHeadGirl"
      : "personHead";
  const torso = options.npc ? "npcTorso" : "personTorso";
  const shadowY = y + cellH * 0.96;

  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,.88)";
  ctx.beginPath();
  ctx.ellipse(x, shadowY, cellW * 0.5, cellH * 0.14, -0.12, 0, Math.PI * 2);
  ctx.fill();

  // Legs and arms occupy their own animated layers; the head remains fixed.
  const legSprite = legPhase > 0.24 ? "legLeft" : legPhase < -0.24 ? "legRight" : "legStill";
  const legY = y + cellH * 0.52;
  drawLobbySprite(ctx, LOBBY_SPRITES[legSprite], x, legY, pixelW, pixelH);
  const armOffset = cellW * 0.025;
  drawLobbySprite(
    ctx,
    LOBBY_SPRITES[armL ? "armSwing" : "armStill"],
    x - cellW * 0.15 - (armL ? armOffset : 0),
    y + cellH * 0.06,
    pixelW,
    pixelH,
  );
  drawLobbySprite(
    ctx,
    LOBBY_SPRITES[armR ? "armSwing" : "armStill"],
    x + cellW * 0.15 + (armR ? armOffset : 0),
    y + cellH * 0.06,
    pixelW,
    pixelH,
  );
  drawLobbySprite(ctx, LOBBY_SPRITES[torso], x, y + cellH * 0.13, pixelW, pixelH);
  drawLobbySprite(ctx, LOBBY_SPRITES[head], x + cellW * 0.01, y - cellH * 0.37, pixelW, pixelH);
  ctx.restore();
}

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
