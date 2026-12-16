/**
 * Dialogue portraits: large shaded ASCII busts in the same look as the world, generated from a small
 * spec per character (hair, skin, outfit, accessory) so the portrait matches the 3D person.
 * Expressions: professional, happy, sad, mad, nervous, surprised. Heads stay still; both eyes blink together.
 */
export type Expression = "professional" | "happy" | "sad" | "mad" | "nervous" | "surprised";
export type PortraitSpec = {
  skin: string;
  hair: string;
  hairStyle: "bob" | "crop" | "slick" | "none";
  outfit: string;
  shirt: string;
  tie?: string;
  accessory: "none" | "cap" | "hardhat" | "glasses";
  accessoryColor?: string;
};
export type Cell = { ch: string; color: string };

export const PORTRAIT_W = 44;
export const PORTRAIT_H = 36;
export const MOOD_COLOR: Record<Expression, string> = {
  professional: "#ffb347",
  happy: "#9be38d",
  sad: "#7aa7ff",
  mad: "#ff6b5a",
  nervous: "#ffe27a",
  surprised: "#ff7ae0",
};

export const PORTRAITS: Record<string, PortraitSpec> = {
  Reception: { skin: "#dcae8c", hair: "#b07a52", hairStyle: "bob", outfit: "#1a8d98", shirt: "#f0f0f0", tie: "#ff7a59", accessory: "none" },
  Security: { skin: "#c79a76", hair: "#8a8a9a", hairStyle: "crop", outfit: "#3558a8", shirt: "#6a7fb8", accessory: "cap", accessoryColor: "#26407a" },
  Visitor: { skin: "#d5a585", hair: "#a8845e", hairStyle: "slick", outfit: "#8a8470", shirt: "#c9d2b8", tie: "#8a4a4a", accessory: "none" },
  Builder: { skin: "#c79a76", hair: "#9a7a5a", hairStyle: "crop", outfit: "#e0782a", shirt: "#e8d9a0", accessory: "hardhat", accessoryColor: "#f0b020" },
  Engineer: { skin: "#d5a585", hair: "#7a7aa0", hairStyle: "bob", outfit: "#3e5068", shirt: "#7ad0e0", accessory: "glasses", accessoryColor: "#9ad8ff" },
  shopkeeper: { skin: "#d9a882", hair: "#a89478", hairStyle: "slick", outfit: "#7a3a8a", shirt: "#e6e0d0", tie: "#ffb347", accessory: "none" },
};

/** Roster people register their own face so their portrait matches them. */
export const registerPortrait = (id: string, spec: PortraitSpec) => { PORTRAITS[id] = spec; };

const RAMP = ".:-=+*#%@";
const shade = (b: number) => RAMP[Math.max(0, Math.min(RAMP.length - 1, Math.round(b * (RAMP.length - 1))))];

function put(grid: Cell[][], x: number, y: number, text: string, color: string) {
  for (let i = 0; i < text.length; i++) {
    const xx = x + i;
    if (xx >= 0 && xx < PORTRAIT_W && y >= 0 && y < PORTRAIT_H && text[i] !== " ") grid[y][xx] = { ch: text[i], color };
  }
}

const EYES: Record<Expression, string> = { professional: "(o)", happy: "^-^", sad: "(o)", mad: "(o)", nervous: "(O)", surprised: "(O)" };
const MOUTH: Record<Expression, string> = { professional: "-----", happy: "\\___/", sad: "/---\\", mad: "=====", nervous: "~~~~~", surprised: " (O) " };

/** Build the portrait as a grid of coloured cells. */
export function buildPortrait(spec: PortraitSpec, expression: Expression, blink: boolean): Cell[][] {
  const grid: Cell[][] = Array.from({ length: PORTRAIT_H }, () => Array.from({ length: PORTRAIT_W }, () => ({ ch: " ", color: "#000" })));
  const cx = 22;
  const lit = (x: number, y: number, rx: number, ry: number, cxx: number, cyy: number) => {
    const nx = (x - cxx) / rx, ny = (y - cyy) / ry;
    return 0.72 - 0.32 * nx - 0.18 * ny; // light from the upper left
  };
  // shoulders and outfit
  for (let y = 26; y < PORTRAIT_H; y++) {
    const half = 8 + (y - 26) * 1.7;
    for (let x = Math.ceil(cx - half); x <= Math.floor(cx + half); x++) {
      if (x < 0 || x >= PORTRAIT_W) continue;
      grid[y][x] = { ch: shade(Math.max(0.2, lit(x, y, 22, 12, cx, 30))), color: spec.outfit };
    }
  }
  // shirt V and tie
  for (let y = 26; y < PORTRAIT_H; y++) {
    const w = Math.max(0, 4 - Math.floor((y - 26) / 2));
    for (let x = cx - w; x <= cx + w; x++) if (w > 0) grid[y][x] = { ch: "=", color: spec.shirt };
    if (spec.tie) put(grid, cx, y, "#", spec.tie);
  }
  // neck
  for (let y = 23; y < 27; y++) for (let x = cx - 3; x <= cx + 3; x++) grid[y][x] = { ch: shade(0.35), color: spec.skin };
  // hair back (bob falls past the jaw)
  if (spec.hairStyle === "bob") {
    for (let y = 6; y < 24; y++) for (let x = cx - 12; x <= cx + 12; x++) {
      const nx = (x - cx) / 12, ny = (y - 14) / 11;
      if (nx * nx + ny * ny < 1) grid[y][x] = { ch: shade(0.5 + 0.2 * Math.sin(x + y)), color: spec.hair };
    }
  }
  // face
  for (let y = 3; y < 26; y++) for (let x = cx - 10; x <= cx + 10; x++) {
    const nx = (x - cx) / 9, ny = (y - 14) / 11;
    if (nx * nx + ny * ny < 1) grid[y][x] = { ch: shade(lit(x, y, 9, 11, cx, 14)), color: spec.skin };
  }
  // hair front
  if (spec.hairStyle !== "none") {
    for (let y = 2; y < 14; y++) for (let x = cx - 12; x <= cx + 12; x++) {
      const nx = (x - cx) / 11, ny = (y - 12) / 11;
      const fringe = spec.hairStyle === "slick" ? y < 8 + Math.abs(x - cx) * 0.25 : y < 9 + Math.abs(x - cx) * 0.35;
      if (nx * nx + ny * ny < 1 && fringe) grid[y][x] = { ch: shade(0.45 + 0.25 * Math.sin(x * 1.3)), color: spec.hair };
    }
  }
  // cap / hard hat
  if (spec.accessory === "cap" || spec.accessory === "hardhat") {
    const c = spec.accessoryColor ?? "#444";
    for (let y = 1; y < 9; y++) for (let x = cx - 11; x <= cx + 11; x++) {
      const nx = (x - cx) / 11, ny = (y - 8) / 8;
      if (nx * nx + ny * ny < 1) grid[y][x] = { ch: shade(0.6 - 0.2 * nx), color: c };
    }
    put(grid, cx - 13, 8, "▀".repeat(26).replace(/▀/g, "="), c);
  }
  // brows and eyes
  const eyeY = 13;
  const eye = blink ? "---" : EYES[expression];
  const browL = expression === "mad" ? "\\\\\\" : expression === "sad" || expression === "nervous" ? "///" : expression === "surprised" ? "___" : "---";
  const browR = expression === "mad" ? "///" : expression === "sad" || expression === "nervous" ? "\\\\\\" : expression === "surprised" ? "___" : "---";
  put(grid, cx - 7, eyeY - 2, browL, spec.hair);
  put(grid, cx + 4, eyeY - 2, browR, spec.hair);
  put(grid, cx - 7, eyeY, eye, "#f4f4f4");
  put(grid, cx + 4, eyeY, eye, "#f4f4f4");
  if (!blink && expression !== "happy") { put(grid, cx - 6, eyeY, "o", "#1a1a22"); put(grid, cx + 5, eyeY, "o", "#1a1a22"); }
  if (spec.accessory === "glasses") {
    const c = spec.accessoryColor ?? "#9ad8ff";
    put(grid, cx - 9, eyeY - 1, "[=====]", c); put(grid, cx - 9, eyeY + 1, "[=====]", c);
    put(grid, cx + 2, eyeY - 1, "[=====]", c); put(grid, cx + 2, eyeY + 1, "[=====]", c);
    put(grid, cx - 2, eyeY, "--", c);
  }
  // nose, mouth, sweat
  put(grid, cx - 1, 17, "'.", "#7a5a48");
  put(grid, cx - 2, 20, MOUTH[expression], expression === "happy" ? "#d86a6a" : "#7a3a3a");
  if (expression === "nervous") put(grid, cx + 10, 10, "'", "#9ad8ff");
  return grid;
}
