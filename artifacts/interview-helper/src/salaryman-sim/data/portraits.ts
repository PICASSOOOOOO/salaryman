/**
 * Dialogue portraits: large shaded ASCII busts in the same look as the world, generated from a small
 * spec per character (hair, skin, outfit, accessory) so the portrait matches the 3D person.
 * Expressions: professional, happy, sad, mad, nervous, surprised. Both eyes blink together, but the portrait
 * is alive: people blink on their own rhythm (sometimes twice), glance around, move their mouth while they talk,
 * and their hair sways. How much depends on who they are and their mood (personalityFor).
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
  /** 0-1: picks the bone structure (face width and length, jaw, eye spacing, nose, mouth, facial hair), so no two people share a face. */
  seed?: number;
};
const hashSpec = (s: PortraitSpec) => { let h = 2166136261; for (const ch of `${s.skin}${s.hair}${s.hairStyle}${s.outfit}${s.shirt}${s.tie ?? ""}${s.accessory}`) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return ((h >>> 0) % 10000) / 10000; };
/** The face's structure from its seed: each part from a different slice of the number. */
function structure(spec: PortraitSpec) {
  const s = spec.seed ?? hashSpec(spec);
  const d = (k: number, n: number) => Math.floor(((s * 9973 * (k + 1)) % 1) * n);
  return {
    rx: 8 + d(1, 3),            // face half-width 8-10
    ry: 9 + d(2, 2),            // face half-length 9-10 (heads were a little long)
    jaw: (["round", "square", "narrow"] as const)[d(3, 3)],
    gap: 6 + d(4, 3),           // eye spacing
    nose: ["'.", "/.", "|.", "(.", "J."][d(5, 5)],
    mouth: d(6, 3),             // mouth width variant
    beard: (["none", "none", "none", "mustache", "stubble", "beard"] as const)[d(7, 6)],
    browLift: d(8, 2),          // brows sit one row higher on some faces
    long: d(9, 4) === 0,        // some wear their hair long
  };
}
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
  Dancer: { skin: "#d9a882", hair: "#14110f", hairStyle: "slick", outfit: "#5a5d63", shirt: "#e6e0d0", tie: "#c24a8a", accessory: "none" },
  Yakuza: { skin: "#d5a585", hair: "#0a0a0a", hairStyle: "slick", outfit: "#0a0a0c", shirt: "#f4f4f4", tie: "#c0101a", accessory: "glasses", accessoryColor: "#1a1a1a" },
  // The Plug's four dealers, each their own face (working names)
  "Dealer-ROOK": { skin: "#c08a66", hair: "#121212", hairStyle: "crop", outfit: "#0e0e12", shirt: "#2a2a30", tie: "#7a1018", accessory: "none", seed: 9101 },
  "Dealer-VESPER": { skin: "#e0b494", hair: "#3a1a2a", hairStyle: "bob", outfit: "#1a0f1c", shirt: "#d8c8d0", tie: "#b02a6a", accessory: "none", seed: 9102 },
  "Dealer-TALLY": { skin: "#a87a5a", hair: "#6a6a6a", hairStyle: "slick", outfit: "#16161c", shirt: "#e8e8e8", tie: "#1a1a1a", accessory: "glasses", accessoryColor: "#c9a24a", seed: 9103 },
  "Dealer-MOTH": { skin: "#d8b8a0", hair: "#d8d0c0", hairStyle: "crop", outfit: "#2a2a24", shirt: "#4a4a3a", accessory: "cap", accessoryColor: "#1a1a16", seed: 9104 },
  Collector: { skin: "#b8876a", hair: "#1c1c22", hairStyle: "slick", outfit: "#1a1a24", shirt: "#d8d8d8", tie: "#ff3df2", accessory: "glasses", accessoryColor: "#9ad8ff" },
  Visitor: { skin: "#d5a585", hair: "#a8845e", hairStyle: "slick", outfit: "#8a8470", shirt: "#c9d2b8", tie: "#8a4a4a", accessory: "none" },
  Builder: { skin: "#c79a76", hair: "#9a7a5a", hairStyle: "crop", outfit: "#e0782a", shirt: "#e8d9a0", accessory: "hardhat", accessoryColor: "#f0b020" },
  // the replicant mechanic: pale cool skin, a cyan line at the throat, work goggles
  Mechanic: { skin: "#c6ced4", hair: "#0e1216", hairStyle: "crop", outfit: "#1c2638", shirt: "#262e3a", tie: "#16c6e0", accessory: "glasses", accessoryColor: "#16c6e0" },
  Engineer: { skin: "#d5a585", hair: "#7a7aa0", hairStyle: "bob", outfit: "#3e5068", shirt: "#7ad0e0", accessory: "glasses", accessoryColor: "#9ad8ff" },
  shopkeeper: { skin: "#d9a882", hair: "#a89478", hairStyle: "slick", outfit: "#7a3a8a", shirt: "#e6e0d0", tie: "#ffb347", accessory: "none" },
};

/** Roster people register their own face so their portrait matches them. */
export const registerPortrait = (id: string, spec: PortraitSpec) => { PORTRAITS[id] = spec; };

/** How a face behaves: a pure function of who they are and how they feel, so each person is recognisable. */
export type Personality = { blinkEveryMs: number; swayAmp: number; glanceEveryMs: number; doubleBlink: number };
export function personalityFor(id: string, mood: Expression): Personality {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const u = (h % 1000) / 1000;
  const moodBlink: Record<Expression, number> = { professional: 1, happy: 0.9, sad: 1.25, mad: 1.9, nervous: 0.45, surprised: 1.4 };
  const moodGlance: Record<Expression, number> = { professional: 1, happy: 0.8, sad: 1.6, mad: 2.4, nervous: 0.35, surprised: 1.2 };
  return {
    blinkEveryMs: Math.round((2400 + u * 3400) * moodBlink[mood]),
    swayAmp: (0.9 + u * 1.2) * (mood === "happy" ? 1.3 : mood === "mad" ? 0.5 : 1),
    glanceEveryMs: Math.round((2200 + (1 - u) * 3000) * moodGlance[mood]),
    doubleBlink: 0.15 + u * 0.25,
  };
}

/** Eyelid closure 0..1 for a blink that started `ms` ago: lids drop fast, pause shut, then lift a little slower. */
export function blinkAmount(ms: number): number {
  if (ms < 0 || ms > 260) return 0;
  if (ms < 70) return 0.5;
  if (ms < 150) return 1;
  if (ms < 210) return 0.5;
  return 0.2;
}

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
export type Motion = { /** seconds, drives the hair */ t?: number; sway?: number; /** -1 left, 0 centre, 1 right */ gaze?: number; talk?: boolean; talkPhase?: number };
export function buildPortrait(spec: PortraitSpec, expression: Expression, blinkIn: boolean | number, motion: Motion = {}): Cell[][] {
  const closure = typeof blinkIn === "number" ? blinkIn : blinkIn ? 1 : 0;
  const blink = closure >= 0.75;
  const half = closure > 0 && closure < 0.75;
  const t = motion.t ?? 0, amp = motion.sway ?? 0;
  // hair swings from the roots: nothing at the crown, a cell or two at the tips
  const swing = (y: number, k = 1) => Math.round(Math.sin(t * 1.5 + y * 0.35) * amp * k * Math.max(0, (y - 5) / 14));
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
      const sw = swing(y);
      if (nx * nx + ny * ny < 1) {
        const gx = x + sw;
        if (gx >= 0 && gx < PORTRAIT_W) grid[y][gx] = { ch: (x + y) % 5 === 0 ? "|" : shade(0.5 + 0.2 * Math.sin(x + y)), color: spec.hair };
      }
    }
  }
  const st = structure(spec);
  // long hair falls behind the shoulders
  if (st.long && spec.hairStyle !== "none") {
    for (let y = 8; y < 30; y++) for (const side of [-1, 1]) for (let k = 0; k < 4; k++) {
      const gx = cx + side * (st.rx + 1 + k) + swing(y);
      if (gx >= 0 && gx < PORTRAIT_W && y < PORTRAIT_H) grid[y][gx] = { ch: (y + k) % 4 === 0 ? "|" : shade(0.5), color: spec.hair };
    }
  }
  // ears
  for (const dx of [-(st.rx + 1), st.rx + 1]) put(grid, cx + dx, 15, dx < 0 ? "(" : ")", spec.skin);
  // face: its width, length and jaw differ person to person
  for (let y = 3; y < 27; y++) for (let x = cx - 12; x <= cx + 12; x++) {
    const lower = y > 14;
    const jawK = !lower ? 1 : st.jaw === "square" ? 0.85 : st.jaw === "narrow" ? 1.15 : 1;
    const nx = (x - cx) / st.rx, ny = ((y - 14) / st.ry) * (lower ? jawK : 1);
    if (nx * nx + ny * ny < 1) grid[y][x] = { ch: shade(lit(x, y, st.rx, st.ry, cx, 14)), color: spec.skin };
  }
  // hair front
  if (spec.hairStyle !== "none") {
    for (let y = 2; y < 14; y++) for (let x = cx - 12; x <= cx + 12; x++) {
      const nx = (x - cx) / 11, ny = (y - 12) / 11;
      const fringe = spec.hairStyle === "slick" ? y < 8 + Math.abs(x - cx) * 0.25 : y < 9 + Math.abs(x - cx) * 0.35;
      // the fringe tips lift and settle
      const tip = y >= 7 ? Math.round(Math.max(0, Math.sin(t * 1.8 + x * 0.6)) * amp * 0.9) : 0;
      if (nx * nx + ny * ny < 1 && fringe) {
        const gx = x + (spec.hairStyle === "bob" ? 0 : tip);
        if (gx >= 0 && gx < PORTRAIT_W) grid[y][gx] = { ch: (x * 3 + y) % 7 === 0 ? "/" : shade(0.45 + 0.25 * Math.sin(x * 1.3)), color: spec.hair };
      }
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
  const eye = blink ? "---" : half ? "(-)" : EYES[expression];
  const browL = expression === "mad" ? "\\\\\\" : expression === "sad" || expression === "nervous" ? "///" : expression === "surprised" ? "___" : "---";
  const browR = expression === "mad" ? "///" : expression === "sad" || expression === "nervous" ? "\\\\\\" : expression === "surprised" ? "___" : "---";
  const lx = cx - st.gap - 1, rxx = cx + st.gap - 2;
  put(grid, lx, eyeY - 2 - st.browLift, browL, spec.hair);
  put(grid, rxx, eyeY - 2 - st.browLift, browR, spec.hair);
  put(grid, lx, eyeY, eye, "#f4f4f4");
  put(grid, rxx, eyeY, eye, "#f4f4f4");
  if (!blink && !half && expression !== "happy") {
    // the eyes wander: the pupils shift a cell when they look to the side
    const g = Math.max(-1, Math.min(1, Math.round(motion.gaze ?? 0)));
    put(grid, lx + 1 + g, eyeY, "o", "#1a1a22"); put(grid, rxx + 1 + g, eyeY, "o", "#1a1a22");
  }
  if (spec.accessory === "glasses") {
    const c = spec.accessoryColor ?? "#9ad8ff";
    put(grid, cx - 9, eyeY - 1, "[=====]", c); put(grid, cx - 9, eyeY + 1, "[=====]", c);
    put(grid, cx + 2, eyeY - 1, "[=====]", c); put(grid, cx + 2, eyeY + 1, "[=====]", c);
    put(grid, cx - 2, eyeY, "--", c);
  }
  // nose, mouth, sweat
  put(grid, cx - 1, 17, st.nose, "#7a5a48");
  // facial hair
  if (st.beard === "mustache") put(grid, cx - 3, 19, "~~~~~~~", spec.hair);
  else if (st.beard === "stubble") for (let x = cx - 6; x <= cx + 6; x += 2) { put(grid, x, 21, ".", spec.hair); put(grid, x + 1, 22, ".", spec.hair); }
  else if (st.beard === "beard") for (let y = 19; y < 25; y++) for (let x = cx - 7 + (y - 19); x <= cx + 7 - (y - 19); x++) if (y > 20 || Math.abs(x - cx) > 2) grid[y][x] = { ch: (x + y) % 3 === 0 ? "%" : "#", color: spec.hair };
  const talkOpen = motion.talk && Math.floor((motion.talkPhase ?? 0) * 7) % 3 !== 0;
  put(grid, cx - 2 - (st.mouth === 2 ? 1 : 0), 20, talkOpen ? "\\ O /" : st.mouth === 2 ? ` ${MOUTH[expression]} ` : MOUTH[expression], expression === "happy" ? "#d86a6a" : "#9a4a52");
  if (talkOpen) put(grid, cx - 2, 21, " \\_/ ", "#6a3038");
  // cheeks and jaw so the face has some weight
  put(grid, cx - st.rx + 1, 17, ":", "#c47a6a"); put(grid, cx + st.rx - 1, 17, ":", "#c47a6a");
  if (expression === "nervous") put(grid, cx + 10, 10, "'", "#9ad8ff");
  return grid;
}

/** The player's own faces on the character screen, drawn the same way as everyone else's portrait. */
const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;
registerPortrait("Player-man", { skin: hex(0xd9a882), hair: hex(0x2a2424), hairStyle: "slick", outfit: hex(0x2a3660), shirt: hex(0xc8d6ee), tie: hex(0xb02a3e), accessory: "none", seed: 0.412 });
registerPortrait("Player-woman", { skin: hex(0xe2b394), hair: hex(0x3a2630), hairStyle: "bob", outfit: hex(0x2e3462), shirt: hex(0xf0ead8), accessory: "none", seed: 0.137 });
registerPortrait("Player-replicant", { skin: hex(0xc6ced4), hair: hex(0x2a3038), hairStyle: "crop", outfit: hex(0x3a4452), shirt: hex(0x3a4452), tie: "#3ad8e8", accessory: "none", seed: 0.618 });
