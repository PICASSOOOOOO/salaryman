import { useCallback, useEffect, useRef } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { AsciiSprite } from "../assets";
import {
  drawLobbyGrid,
  getLobbySprite,
  projectLobbyPoint,
} from "./ascii";
import type { LobbyPoint } from "./ascii";

export type LobbyActorPosition = LobbyPoint & {
  kind?: string;
  id?: string;
  /** "sit" while seated. */
  pose?: string;
  sneak?: boolean;
  /** How they move: an even walk, a jog (running), or a tired slouching shuffle. */
  gait?: "walk" | "jog" | "tired";
  /** a gun out, where it is pointed, and where the last shot just went */
  gun?: boolean; aimAt?: { x: number; y: number }; shotAt?: { x: number; y: number };
  /** 0 on the ground, 0..1 through a hop. */
  hop?: number;
  /** 0 to 1 through a dodge roll (0 when not rolling). */
  roll?: number;
  /** riding a scooter: its colour (mint, rosso, nero) */
  ride?: string;
  /** carrying a crate in both arms (the moving crew) */
  crate?: boolean;
  /** Ticks left in a knock (0 = none). */
  knock?: number;
  fight?: number;
  punch?: number;
  /** What is in the striking hand, drawn in the world: it also sets the fighting stance. */
  arm?: "knife" | "bat" | "pipe" | "crowbar";
  /** Guard up, out of breath, or slipping a blow. */
  form?: "guard" | "spent" | "duck";
  /** The way they face while standing still, in radians (0 south, east positive); a fight points at the other person. */
  look?: number;
  /** Dance id while the player is dancing (data/toru.ts). */
  dance?: string;
  /** A real player's name: drawn as a tag over them (NPCs never get one). */
  tag?: string;
  /** A real player's standing in the tower: owner, staff or guest ([SIMPLE] glyph). */
  role?: string;
  /** A real player just pulled to their office from the phone: drawn with a portal of static. */
  warp?: boolean;
};

export type LobbyCanvasObject = LobbyPoint & {
  /** Exact sprite key from the lobby scene data; each object has its own artwork. */
  spriteKey: string;
  id?: string;
  /** turned by hand to face this way */
  face?: "n" | "s" | "e" | "w";
};

export type LobbyCanvasProps = {
  /** [SIMPLE] your own standing: owner (★), staff (a shape) or guest (a special character). */
  myRole?: "owner" | "staff" | "guest";
  /** [SIMPLE] draw nothing but this: the phone is the office, not the building. */
  only?: { x0: number; y0: number; x1: number; y1: number } | null;
  /** [SIMPLE] the office radio, named on the map so it is easy to find. */
  radioTag?: { x: number; y: number; on: boolean } | null;
  floorWidth: number;
  floorHeight: number;
  floorRows: readonly string[];
  cameraFocus: LobbyPoint;
  zoom: number;
  player: LobbyActorPosition & {
    identity?: "boy" | "girl";
    walking: boolean;
    /** Name is displayed only when isRemote is explicitly true. */
    name?: string;
    isRemote?: boolean;
  };
  npcs?: LobbyActorPosition[];
  fixtures?: LobbyCanvasObject[];
  props?: LobbyCanvasObject[];
  /** View rotation in quarter turns (3D renderer only; the 2D renderer ignores it). */
  viewQuarter?: number;
  /** Lift the base light for floors built from narrow hallways and suites. */
  bright?: boolean;
  /** The floor's own look: material, pattern, wall color and neon trim (data/floor-styles.ts). */
  floorStyle?: import("../data/floor-styles").FloorStyle;
  /** 0 to 1: how well the building is kept. Low care dims the lights and lets the neon ring out. */
  care?: number;
  onZoomChange: (nextZoom: number) => void;
  /** Receives a destination in floor-tile coordinates, not canvas pixels. */
  onTapToWalk: (destination: LobbyPoint) => void;
  /** When set, only this rectangle of the floor is shown (an elevator lobby up close); everything else is cut away. */
  /** A name tag floating above the thing the player stands near. */
  labelAt?: { text: string; x: number; y: number } | null;
  focusRect?: { x0: number; x1: number; y0: number; y1: number } | null;
  /** private rooms (frosted): a lid over each that only lifts for someone inside it */
  privacyRects?: Array<{ x0: number; y0: number; x1: number; y1: number }>;
  /** When set, the camera travels here to watch (a shop at work) instead of following the player. */
  watch?: { x: number; y: number } | null;
  /** [FULL] Film camera (user, Dec 21, the game REPLACED as the reference): while set, the camera eases in low and close,
   *  turns side-on to the line between you and this person, and frames you both. strength 1 a fight, ~0.45 a conversation. */
  /** a full-screen scene covers the world: stop drawing it */
  hold?: boolean;
  cinema?: { x: number; y: number; strength: number } | null;
  /** The marked destination on this floor: a magenta beacon over it, pinned to the screen edge when it is off screen. */
  waypoint?: { x: number; y: number; label: string } | null;
  /** the player's own suite: a lit sign with the name they gave it, over its door */
  ownSign?: { x: number; y: number; name: string; logo: { shape: string; fg: string; bg: string; glyph: string }; image?: string } | null;
  /** suites other players hold on this floor: their signs, built the same way */
  otherSigns?: Array<{ key: string; x: number; y: number; name: string; logo: { shape: string; fg: string; bg: string; glyph: string }; image?: string }>;
  className?: string;
  ariaLabel?: string;
};

type SceneDrawState = {
  origin: LobbyPoint;
  tileW: number;
  tileH: number;
};

const MIN_ZOOM = 0.3;
const MAX_ZOOM = 2.4;
const BASE_TILE_W = 34;
const BASE_TILE_H = 21;
const ASCII_RAMP = " .:-=+*#%@";

const OBJECT_INK: Record<string, string> = {
  "reception-desk": "#65e8dc",
  "vehicle-kiosk-west": "#f27cce",
  "vehicle-kiosk-east": "#51d7ee",
  "car-sedan": "#e8b56e",
  "car-coupe": "#6ad8e7",
  "atm-lobby": "#f3c36d",
  "vending-lobby": "#eb8b6b",
  "payphone-lobby": "#67d6d5",
  "radio-lobby": "#ff4fd8",
  "jobboard-lobby": "#7fe8ff",
  "service-elevator": "#a8c99b",
  "elevator-s4": "#8fb8c8",
  "elevator-s5": "#8fb8c8",
  "elevator-s6": "#8fb8c8",
  "stairwell-west": "#8bbf8c",
  "stairwell-east": "#95bda5",
};

function spriteInk(key: string): string {
  if (OBJECT_INK[key]) return OBJECT_INK[key];
  if (key.startsWith("elevator-")) return "#70d5ca";
  if (key.startsWith("plant-")) return "#7acb76";
  if (key.startsWith("pillar-")) return "#94aaa0";
  if (key.startsWith("bench-") || key === "chair-south") return "#c7a66b";
  if (key.startsWith("glass-")) return "#72d9e8";
  return "#65c995";
}

function drawLightPool(ctx: CanvasRenderingContext2D, point: LobbyPoint, color: string, tileW: number, tileH: number) {
  const gradient = ctx.createRadialGradient(point.x, point.y, 0, point.x, point.y, tileW * 5.8);
  gradient.addColorStop(0, `${color}35`);
  gradient.addColorStop(0.36, `${color}19`);
  gradient.addColorStop(1, `${color}00`);
  ctx.save();
  ctx.fillStyle = gradient;
  ctx.beginPath();
  ctx.ellipse(point.x, point.y, tileW * 5.8, tileH * 5.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawFixtureImage(
  ctx: CanvasRenderingContext2D,
  sprite: AsciiSprite,
  key: string,
  point: LobbyPoint,
  tileW: number,
  tileH: number,
) {
  const ink = spriteInk(key);
  const columns = Math.max(1, ...sprite.map((row) => row.length));
  const fontSize = Math.max(5, tileW * 0.23);
  const glyphW = fontSize * 0.61;
  const glyphH = fontSize * 1.08;
  const bodyW = columns * glyphW + tileW * 0.18;
  const bodyH = sprite.length * glyphH + tileH * 0.12;
  const bodyY = point.y - bodyH * 0.53;

  ctx.save();
  ctx.fillStyle = "rgba(0, 0, 0, 0.82)";
  ctx.beginPath();
  ctx.ellipse(point.x, point.y + bodyH * 0.48, bodyW * 0.64, tileH * 0.2, -0.12, 0, Math.PI * 2);
  ctx.fill();

  if (key.startsWith("plant-")) {
    ctx.strokeStyle = "rgba(93, 208, 123, .72)";
    ctx.lineWidth = Math.max(1.2, tileW * 0.045);
    ctx.beginPath();
    ctx.moveTo(point.x, point.y + tileH * 0.28);
    ctx.quadraticCurveTo(point.x - tileW * 0.2, point.y - tileH * 0.2, point.x - tileW * 0.48, point.y - tileH * 0.7);
    ctx.moveTo(point.x, point.y + tileH * 0.28);
    ctx.quadraticCurveTo(point.x + tileW * 0.2, point.y - tileH * 0.25, point.x + tileW * 0.48, point.y - tileH * 0.76);
    ctx.stroke();
    ctx.fillStyle = "#26623e";
    ctx.fillRect(point.x - tileW * 0.28, point.y + tileH * 0.18, tileW * 0.56, tileH * 0.24);
  } else if (key.startsWith("car-")) {
    const carY = point.y + tileH * 0.03;
    ctx.shadowColor = ink;
    ctx.shadowBlur = tileW * 0.42;
    ctx.fillStyle = key === "car-sedan" ? "#927044" : "#286d78";
    ctx.beginPath();
    ctx.moveTo(point.x - tileW * 0.8, carY);
    ctx.lineTo(point.x - tileW * 0.52, carY - tileH * 0.32);
    ctx.lineTo(point.x - tileW * 0.12, carY - tileH * 0.43);
    ctx.lineTo(point.x + tileW * 0.55, carY - tileH * 0.25);
    ctx.lineTo(point.x + tileW * 0.78, carY + tileH * 0.05);
    ctx.lineTo(point.x + tileW * 0.66, carY + tileH * 0.36);
    ctx.lineTo(point.x - tileW * 0.62, carY + tileH * 0.36);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = "#091013";
    ctx.beginPath();
    ctx.ellipse(point.x - tileW * 0.47, carY + tileH * 0.32, tileW * 0.13, tileH * 0.12, 0, 0, Math.PI * 2);
    ctx.ellipse(point.x + tileW * 0.48, carY + tileH * 0.32, tileW * 0.13, tileH * 0.12, 0, 0, Math.PI * 2);
    ctx.fill();
  } else {
    const isGlass = key.startsWith("glass-");
    const isPillar = key.startsWith("pillar-");
    const isSeat = key.startsWith("bench-") || key === "chair-south";
    const radius = Math.max(2, tileW * 0.09);
    const blockTop = isGlass ? bodyY + bodyH * 0.08 : bodyY;
    const blockH = isGlass ? bodyH * 0.9 : isPillar ? bodyH * 1.14 : bodyH * 0.82;
    const blockW = isPillar ? bodyW * 0.46 : isSeat ? bodyW * 0.9 : bodyW;
    const blockX = point.x - blockW / 2;
    ctx.shadowColor = ink;
    ctx.shadowBlur = key.includes("kiosk") || key === "reception-desk" ? tileW * 0.55 : tileW * 0.24;
    ctx.fillStyle = isGlass ? "rgba(42, 140, 154, .35)" : key.startsWith("plant-") ? "#12321d" : "#102022";
    if (typeof ctx.roundRect === "function") {
      ctx.beginPath();
      ctx.roundRect(blockX, blockTop, blockW, blockH, radius);
      ctx.fill();
    } else {
      ctx.fillRect(blockX, blockTop, blockW, blockH);
    }
    ctx.shadowBlur = 0;
    ctx.strokeStyle = `${ink}b0`;
    ctx.lineWidth = Math.max(1, tileW * 0.035);
    ctx.strokeRect(blockX, blockTop, blockW, blockH);
    if (isGlass) {
      ctx.strokeStyle = `${ink}88`;
      ctx.beginPath();
      ctx.moveTo(point.x - blockW * 0.18, blockTop + tileH * 0.1);
      ctx.lineTo(point.x - blockW * 0.18, blockTop + blockH - tileH * 0.06);
      ctx.moveTo(point.x + blockW * 0.18, blockTop + tileH * 0.1);
      ctx.lineTo(point.x + blockW * 0.18, blockTop + blockH - tileH * 0.06);
      ctx.stroke();
    }
  }

  // Original sprite glyphs are the object-specific surface engraving.
  ctx.font = `700 ${fontSize}px "IBM Plex Mono", "Cascadia Mono", monospace`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.shadowColor = ink;
  ctx.shadowBlur = tileW * 0.14;
  sprite.forEach((row, index) => {
    ctx.fillStyle = index === 0 ? `${ink}c0` : ink;
    ctx.fillText(row, point.x, bodyY + glyphH * (index + 0.5));
  });
  ctx.shadowBlur = 0;
  ctx.fillStyle = `${ink}75`;
  ctx.fillRect(point.x - bodyW * 0.42, point.y + bodyH * 0.42, bodyW * 0.84, Math.max(1, tileH * 0.035));
  ctx.restore();
}

function drawLobbyPerson(
  ctx: CanvasRenderingContext2D,
  point: LobbyPoint,
  tileW: number,
  tileH: number,
  timeMs: number,
  actor: { player?: boolean; walking?: boolean; identity?: "boy" | "girl"; kind?: string; id?: string; name?: string; isRemote?: boolean },
) {
  const isPlayer = actor.player === true;
  const role = actor.kind?.toLowerCase() ?? "visitor";
  const walk = isPlayer && actor.walking === true;
  const phase = timeMs / 185;
  const swingA = walk ? Math.sin(phase) * tileW * 0.09 : 0;
  const swingB = walk ? Math.sin(phase + Math.PI) * tileW * 0.09 : 0;
  const legA = walk ? Math.sin(phase + 0.8) * tileW * 0.09 : 0;
  const legB = walk ? Math.sin(phase + 0.8 + Math.PI) * tileW * 0.09 : 0;
  const humanW = tileW * 0.42;

  ctx.save();
  ctx.fillStyle = "rgba(0,0,0,.78)";
  ctx.beginPath();
  ctx.ellipse(point.x, point.y + tileH * 0.43, tileW * 0.3, tileH * 0.12, -0.12, 0, Math.PI * 2);
  ctx.fill();

  let jacket = "#16242a";
  let trim = "#5dd9ca";
  let hair = actor.identity === "girl" ? "#402b39" : "#1b1a1b";
  let skin = actor.identity === "girl" ? "#e1b193" : "#d7a681";
  if (!isPlayer && role.includes("security")) {
    jacket = "#173443";
    trim = "#e4bd66";
    hair = "#161d22";
  } else if (!isPlayer && role.includes("reception")) {
    jacket = "#69375e";
    trim = "#76e1d6";
    hair = "#281b27";
  } else if (!isPlayer) {
    const visitorTones = ["#6a405d", "#385e62", "#75503a", "#4a4f77", "#80534c"];
    jacket = visitorTones[Math.abs((actor.id ?? "visitor").split("").reduce((sum, char) => sum + char.charCodeAt(0), 0)) % visitorTones.length];
    trim = "#e2b878";
    hair = role.includes("staff") ? "#dfc878" : "#272126";
  }

  // Independent lower-body and arm silhouettes. The head is deliberately still.
  ctx.strokeStyle = isPlayer ? "#111b21" : jacket;
  ctx.lineWidth = tileW * 0.115;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(point.x - tileW * 0.07, point.y + tileH * 0.24);
  ctx.lineTo(point.x - tileW * 0.09 + legA, point.y + tileH * 0.54);
  ctx.moveTo(point.x + tileW * 0.07, point.y + tileH * 0.24);
  ctx.lineTo(point.x + tileW * 0.1 + legB, point.y + tileH * 0.54);
  ctx.stroke();
  ctx.fillStyle = "#091114";
  ctx.fillRect(point.x - tileW * 0.2 + legA, point.y + tileH * 0.5, tileW * 0.22, tileH * 0.08);
  ctx.fillRect(point.x + tileW * 0.01 + legB, point.y + tileH * 0.5, tileW * 0.22, tileH * 0.08);

  ctx.strokeStyle = jacket;
  ctx.lineWidth = tileW * 0.13;
  ctx.beginPath();
  ctx.moveTo(point.x - humanW * 0.37, point.y - tileH * 0.09);
  ctx.lineTo(point.x - humanW * 0.52 + swingA, point.y + tileH * 0.19);
  ctx.moveTo(point.x + humanW * 0.37, point.y - tileH * 0.09);
  ctx.lineTo(point.x + humanW * 0.52 + swingB, point.y + tileH * 0.19);
  ctx.stroke();
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.arc(point.x - humanW * 0.52 + swingA, point.y + tileH * 0.2, tileW * 0.04, 0, Math.PI * 2);
  ctx.arc(point.x + humanW * 0.52 + swingB, point.y + tileH * 0.2, tileW * 0.04, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = jacket;
  ctx.beginPath();
  ctx.moveTo(point.x - humanW * 0.46, point.y - tileH * 0.19);
  ctx.lineTo(point.x - humanW * 0.28, point.y - tileH * 0.32);
  ctx.lineTo(point.x + humanW * 0.28, point.y - tileH * 0.32);
  ctx.lineTo(point.x + humanW * 0.46, point.y - tileH * 0.19);
  ctx.lineTo(point.x + humanW * 0.33, point.y + tileH * 0.22);
  ctx.lineTo(point.x - humanW * 0.33, point.y + tileH * 0.22);
  ctx.closePath();
  ctx.fill();
  if (isPlayer) {
    ctx.fillStyle = actor.identity === "girl" ? "#e8e3d4" : "#f1f1e8";
    ctx.beginPath();
    ctx.moveTo(point.x - tileW * 0.1, point.y - tileH * 0.28);
    ctx.lineTo(point.x + tileW * 0.1, point.y - tileH * 0.28);
    ctx.lineTo(point.x + tileW * 0.08, point.y + tileH * 0.13);
    ctx.lineTo(point.x, point.y + tileH * 0.2);
    ctx.lineTo(point.x - tileW * 0.08, point.y + tileH * 0.13);
    ctx.closePath();
    ctx.fill();
    if (actor.identity === "boy") {
      ctx.fillStyle = "#b6488d";
      ctx.beginPath();
      ctx.moveTo(point.x - tileW * 0.025, point.y - tileH * 0.21);
      ctx.lineTo(point.x + tileW * 0.025, point.y - tileH * 0.21);
      ctx.lineTo(point.x + tileW * 0.05, point.y + tileH * 0.11);
      ctx.lineTo(point.x, point.y + tileH * 0.18);
      ctx.lineTo(point.x - tileW * 0.05, point.y + tileH * 0.11);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.strokeStyle = trim;
      ctx.lineWidth = Math.max(1, tileW * 0.025);
      ctx.beginPath();
      ctx.moveTo(point.x - tileW * 0.1, point.y - tileH * 0.23);
      ctx.lineTo(point.x, point.y - tileH * 0.12);
      ctx.lineTo(point.x + tileW * 0.1, point.y - tileH * 0.23);
      ctx.stroke();
    }
  } else {
    ctx.strokeStyle = trim;
    ctx.lineWidth = Math.max(1, tileW * 0.025);
    ctx.beginPath();
    ctx.moveTo(point.x, point.y - tileH * 0.27);
    ctx.lineTo(point.x, point.y + tileH * 0.15);
    ctx.stroke();
  }
  if (!isPlayer && role.includes("security")) {
    ctx.fillStyle = trim;
    ctx.fillRect(point.x - tileW * 0.06, point.y - tileH * 0.04, tileW * 0.12, tileH * 0.12);
    ctx.fillStyle = "#15242b";
    ctx.fillRect(point.x - tileW * 0.22, point.y - tileH * 0.44, tileW * 0.44, tileH * 0.08);
  } else if (!isPlayer && role.includes("reception")) {
    ctx.fillStyle = "#d4a1c0";
    ctx.fillRect(point.x - tileW * 0.035, point.y - tileH * 0.12, tileW * 0.07, tileH * 0.18);
  }

  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.ellipse(point.x, point.y - tileH * 0.43, tileW * 0.13, tileH * 0.16, -0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hair;
  ctx.beginPath();
  ctx.ellipse(point.x, point.y - tileH * 0.49, tileW * 0.14, tileH * 0.105, 0, Math.PI, Math.PI * 2);
  ctx.fill();
  if (isPlayer && actor.identity === "girl") {
    ctx.fillRect(point.x - tileW * 0.14, point.y - tileH * 0.48, tileW * 0.06, tileH * 0.2);
    ctx.fillRect(point.x + tileW * 0.08, point.y - tileH * 0.48, tileW * 0.06, tileH * 0.2);
  }
  if (isPlayer && actor.isRemote === true && actor.name) {
    const labelW = Math.min(tileW * 4, actor.name.length * tileW * 0.17 + tileW * 0.35);
    const labelY = point.y - tileH * 0.9;
    ctx.fillStyle = "rgba(4, 16, 20, .92)";
    if (typeof ctx.roundRect === "function") {
      ctx.beginPath();
      ctx.roundRect(point.x - labelW / 2, labelY, labelW, tileH * 0.34, tileH * 0.08);
      ctx.fill();
    } else {
      ctx.fillRect(point.x - labelW / 2, labelY, labelW, tileH * 0.34);
    }
    ctx.strokeStyle = "rgba(97, 221, 210, .8)";
    ctx.strokeRect(point.x - labelW / 2, labelY, labelW, tileH * 0.34);
    ctx.fillStyle = "#b7fff0";
    ctx.font = `600 ${Math.max(6, tileH * 0.2)}px "IBM Plex Mono", monospace`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(actor.name.slice(0, 24), point.x, labelY + tileH * 0.17, labelW - 4);
  }
  ctx.restore();
}

function processAsciiImage(
  source: CanvasRenderingContext2D,
  target: CanvasRenderingContext2D,
  widthPx: number,
  heightPx: number,
  dpr: number,
) {
  const image = source.getImageData(0, 0, widthPx, heightPx);
  const cell = Math.max(4, Math.round(5.5 * dpr));
  target.setTransform(1, 0, 0, 1, 0, 0);
  target.fillStyle = "#000";
  target.fillRect(0, 0, widthPx, heightPx);
  target.font = `600 ${Math.round(cell * 1.55)}px "IBM Plex Mono", "Cascadia Mono", monospace`;
  target.textAlign = "center";
  target.textBaseline = "middle";
  for (let y = 0; y < heightPx; y += cell) {
    for (let x = 0; x < widthPx; x += cell) {
      let r = 0;
      let g = 0;
      let b = 0;
      let count = 0;
      const maxY = Math.min(heightPx, y + cell);
      const maxX = Math.min(widthPx, x + cell);
      for (let sy = y; sy < maxY; sy += 1) {
        for (let sx = x; sx < maxX; sx += 1) {
          const offset = (sy * widthPx + sx) * 4;
          r += image.data[offset];
          g += image.data[offset + 1];
          b += image.data[offset + 2];
          count += 1;
        }
      }
      if (!count) continue;
      r /= count;
      g /= count;
      b /= count;
      const brightness = (r * 0.24 + g * 0.67 + b * 0.09);
      if (brightness < 13) continue;
      const index = Math.min(ASCII_RAMP.length - 1, Math.floor((brightness / 255) * ASCII_RAMP.length));
      const glyph = ASCII_RAMP[index];
      if (glyph === " ") continue;
      target.fillStyle = `rgb(${Math.min(255, Math.round(r * 1.16))},${Math.min(255, Math.round(g * 1.16))},${Math.min(255, Math.round(b * 1.16))})`;
      target.fillText(glyph, x + cell / 2, y + cell / 2);
    }
  }
}

function clampZoom(value: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, value));
}

function pinchDistance(points: Map<number, PointerEvent>): number {
  const pair = [...points.values()].slice(0, 2);
  if (pair.length < 2) return 0;
  return Math.hypot(pair[0].clientX - pair[1].clientX, pair[0].clientY - pair[1].clientY);
}

export function LobbyCanvas({
  floorWidth,
  floorHeight,
  floorRows,
  cameraFocus,
  zoom,
  player,
  npcs = [],
  fixtures = [],
  props = [],
  onZoomChange,
  onTapToWalk,
  className,
  ariaLabel = "SALARYMAN Tower lobby",
}: LobbyCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const offscreenRef = useRef<HTMLCanvasElement | null>(null);
  const sizeRef = useRef({ width: 0, height: 0, dpr: 1 });
  const sceneRef = useRef<SceneDrawState | null>(null);
  const zoomRef = useRef(zoom);
  const pointersRef = useRef(new Map<number, PointerEvent>());
  const pinchStartRef = useRef<{ distance: number; zoom: number } | null>(null);
  const tapStartRef = useRef<{ x: number; y: number; id: number } | null>(null);
  const onZoomRef = useRef(onZoomChange);
  const onTapRef = useRef(onTapToWalk);
  onZoomRef.current = onZoomChange;
  onTapRef.current = onTapToWalk;

  useEffect(() => {
    zoomRef.current = clampZoom(zoom);
  }, [zoom]);

  const paint = useCallback((timeMs: number) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    const { width, height, dpr } = sizeRef.current;
    if (!canvas || !ctx || !width || !height) return;
    const offscreen = offscreenRef.current ?? document.createElement("canvas");
    offscreenRef.current = offscreen;
    offscreen.width = Math.max(1, Math.round(width * dpr));
    offscreen.height = Math.max(1, Math.round(height * dpr));
    const stage = offscreen.getContext("2d");
    if (!stage) return;
    const scale = zoomRef.current;
    const tileW = BASE_TILE_W * scale;
    const tileH = BASE_TILE_H * scale;
    stage.setTransform(dpr, 0, 0, dpr, 0, 0);
    stage.fillStyle = "#03080a";
    stage.fillRect(0, 0, width, height);
    const roomWash = stage.createLinearGradient(0, 0, width, height);
    roomWash.addColorStop(0, "rgba(17, 43, 50, .42)");
    roomWash.addColorStop(0.44, "rgba(10, 22, 28, .12)");
    roomWash.addColorStop(1, "rgba(35, 17, 40, .28)");
    stage.fillStyle = roomWash;
    stage.fillRect(0, 0, width, height);
    const origin = drawLobbyGrid(
      stage,
      width,
      height,
      floorWidth,
      floorHeight,
      cameraFocus,
      tileW,
      tileH,
      floorRows,
      false,
    );
    sceneRef.current = { origin, tileW, tileH };

    // Low pools of colored light and long reflections make the plate feel polished.
    const pools = [
      { x: 5, y: 7, color: "#ee83cf" },
      { x: 20, y: 5, color: "#67e3d5" },
      { x: 33, y: 8, color: "#f4b965" },
      { x: 8, y: 18, color: "#db87c9" },
      { x: 31, y: 18, color: "#67dceb" },
      { x: 20, y: 25, color: "#f2bd6f" },
    ];
    for (const pool of pools) {
      drawLightPool(
        stage,
        projectLobbyPoint(pool, origin.x, origin.y, tileW, tileH),
        pool.color,
        tileW,
        tileH,
      );
    }
    stage.save();
    stage.globalAlpha = 0.12;
    stage.strokeStyle = "#73d8d0";
    stage.lineWidth = Math.max(1, tileH * 0.07);
    for (let stripe = 0; stripe < 4; stripe += 1) {
      const y = height * (0.76 + stripe * 0.045);
      stage.beginPath();
      stage.moveTo(width * 0.16, y);
      stage.bezierCurveTo(width * 0.38, y - tileH, width * 0.62, y + tileH, width * 0.84, y - tileH * 0.3);
      stage.stroke();
    }
    stage.restore();

    // A room boundary and short service-cavity strokes ground the 3/4 tile plate.
    stage.save();
    stage.strokeStyle = "rgba(98, 193, 166, 0.54)";
    stage.lineWidth = Math.max(1, scale * 0.8);
    stage.beginPath();
    const corners = [
      projectLobbyPoint({ x: 0, y: 0 }, origin.x, origin.y, tileW, tileH),
      projectLobbyPoint({ x: floorWidth, y: 0 }, origin.x, origin.y, tileW, tileH),
      projectLobbyPoint({ x: floorWidth, y: floorHeight }, origin.x, origin.y, tileW, tileH),
      projectLobbyPoint({ x: 0, y: floorHeight }, origin.x, origin.y, tileW, tileH),
    ];
    corners.forEach((point, index) => {
      if (index === 0) stage.moveTo(point.x, point.y);
      else stage.lineTo(point.x, point.y);
    });
    stage.closePath();
    stage.stroke();
    stage.restore();

    type Renderable = { x: number; y: number; draw: (p: LobbyPoint) => void };
    const things: Renderable[] = [];
    for (const object of [...fixtures, ...props]) {
      const sprite = getLobbySprite(object.spriteKey);
      if (!sprite) continue;
      const ink = spriteInk(object.spriteKey);
      things.push({
        x: object.x,
        y: object.y,
        draw: (point) => drawFixtureImage(stage, sprite, object.spriteKey, point, tileW, tileH),
      });
      const point = projectLobbyPoint(object, origin.x, origin.y, tileW, tileH);
      if (object.spriteKey.includes("kiosk") || object.spriteKey === "reception-desk") {
        drawLightPool(stage, { x: point.x, y: point.y - tileH * 0.6 }, ink, tileW * 0.7, tileH * 0.7);
      }
    }
    for (const npc of npcs) {
      things.push({
        x: npc.x,
        y: npc.y,
        draw: (point) => drawLobbyPerson(stage, point, tileW, tileH, timeMs, { kind: npc.kind, id: npc.id }),
      });
    }
    things.push({
      x: player.x,
      y: player.y,
      draw: (point) =>
        drawLobbyPerson(stage, point, tileW, tileH, timeMs, {
          player: true,
          walking: player.walking,
          identity: player.identity,
          name: player.name,
          isRemote: player.isRemote,
        }),
    });
    things.sort((a, b) => a.x + a.y - (b.x + b.y));
    for (const thing of things) {
      const point = projectLobbyPoint({ x: thing.x, y: thing.y }, origin.x, origin.y, tileW, tileH);
      thing.draw(point);
    }
    processAsciiImage(stage, ctx, offscreen.width, offscreen.height, dpr);
  }, [cameraFocus, floorHeight, floorRows, floorWidth, fixtures, npcs, player, props]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      sizeRef.current = { width: rect.width, height: rect.height, dpr };
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      paint(performance.now());
    });
    observer.observe(canvas);
    let frame = 0;
    let lastPaint = 0;
    const animate = (time: number) => {
      if (time - lastPaint >= 33) {
        paint(time);
        lastPaint = time;
      }
      frame = window.requestAnimationFrame(animate);
    };
    frame = window.requestAnimationFrame(animate);
    return () => {
      observer.disconnect();
      window.cancelAnimationFrame(frame);
    };
  }, [paint]);

  const zoomTo = useCallback((next: number) => {
    const normalized = clampZoom(next);
    zoomRef.current = normalized;
    onZoomRef.current(normalized);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const handleWheel = (event: WheelEvent) => {
      event.preventDefault();
      zoomTo(zoomRef.current * Math.exp(-event.deltaY * 0.0012));
    };
    canvas.addEventListener("wheel", handleWheel, { passive: false });
    return () => canvas.removeEventListener("wheel", handleWheel);
  }, [zoomTo]);

  const toLocal = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: event.clientY - rect.top };
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointersRef.current.set(event.pointerId, event.nativeEvent);
    const point = toLocal(event);
    if (pointersRef.current.size === 1) tapStartRef.current = { ...point, id: event.pointerId };
    if (pointersRef.current.size === 2) {
      tapStartRef.current = null;
      pinchStartRef.current = { distance: pinchDistance(pointersRef.current), zoom: zoomRef.current };
    }
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!pointersRef.current.has(event.pointerId)) return;
    pointersRef.current.set(event.pointerId, event.nativeEvent);
    const pinch = pinchStartRef.current;
    if (pinch && pointersRef.current.size >= 2) {
      const distance = pinchDistance(pointersRef.current);
      if (pinch.distance > 0) zoomTo(pinch.zoom * (distance / pinch.distance));
    }
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const point = toLocal(event);
    const start = tapStartRef.current;
    pointersRef.current.delete(event.pointerId);
    if (pointersRef.current.size < 2) pinchStartRef.current = null;
    if (start?.id === event.pointerId && pointersRef.current.size === 0) {
      const moved = Math.hypot(point.x - start.x, point.y - start.y);
      const scene = sceneRef.current;
      if (moved < 12 && scene) {
        const dx = (point.x - sizeRef.current.width / 2) + projectLobbyPoint(
          cameraFocus,
          0,
          0,
          scene.tileW,
          scene.tileH,
        ).x;
        const dy = (point.y - sizeRef.current.height / 2) + projectLobbyPoint(
          cameraFocus,
          0,
          0,
          scene.tileW,
          scene.tileH,
        ).y;
        const stepX = dx / (scene.tileW * 0.5);
        const stepY = dy / (scene.tileH * 0.5);
        onTapRef.current({
          x: Math.max(0, Math.min(floorWidth - 1, (stepX + stepY) * 0.5)),
          y: Math.max(0, Math.min(floorHeight - 1, (stepY - stepX) * 0.5)),
        });
      }
    }
    if (start?.id === event.pointerId) tapStartRef.current = null;
  };

  const handlePointerCancel = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(event.pointerId);
    tapStartRef.current = null;
    pinchStartRef.current = null;
  };

  return (
    <canvas
      ref={canvasRef}
      className={className}
      role="img"
      aria-label={ariaLabel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
      style={{
        display: "block",
        width: "100%",
        height: "100%",
        minHeight: 220,
        background: "#000",
        touchAction: "none",
        cursor: "crosshair",
        imageRendering: "pixelated",
      }}
    />
  );
}

export default LobbyCanvas;
