/**
 * Every floor has its own look (user, Dec 17): the floor's material and pattern, the wall color, and the neon trim.
 * Kept bright enough to read through the ASCII pass (the sim is indoors under artificial light).
 */
export type FloorPattern = "marble" | "terrazzo" | "tile" | "carpet" | "planks" | "concrete";
export type FloorStyle = {
  name: string;
  pattern: FloorPattern;
  /** Base and detail colors of the floor (CSS hex). */
  base: string;
  detail: string;
  /** Wall body and the neon trim along counters and edges (0xRRGGBB). */
  wall: number;
  trim: number;
  /** Ceiling height in tiles (user, Dec 19: "the lobby has high ceilings, mezzanine too, the rest have normal heights"). */
  ceiling?: number;
};
/** Normal floors are 4 tiles to the ceiling; the lobby and the Mezzanine are high. */
export const NORMAL_CEILING = 4;
export const HIGH_CEILING = 6.5;

const S = (name: string, pattern: FloorPattern, base: string, detail: string, wall: number, trim: number): FloorStyle => ({ name, pattern, base, detail, wall, trim });

// office floors (user, Dec 18: "bring it back to an office setting; offices aren't warm, they're stale; I want a mix"):
// cool, neutral carpet tile, vinyl and polished concrete for work floors; homes and the hotel keep some warmth
export const FLOOR_STYLES: Record<string, FloorStyle> = {
  "01": { ...S("Lobby polished stone", "marble", "#b4aca0", "#d2ccc0", 0x3e3e44, 0x22e0ff), ceiling: HIGH_CEILING },
  "02": { ...S("Mezzanine terrazzo", "terrazzo", "#a8a6a2", "#85837f", 0x3c3e44, 0xffb347), ceiling: HIGH_CEILING },
  "03": S("Gray carpet tile", "carpet", "#7d8288", "#6c7177", 0x34383f, 0x22e0ff),
  "04": S("Slate-blue carpet tile", "carpet", "#6f7a86", "#606a75", 0x323840, 0x7dffb0),
  "05": S("Office vinyl", "tile", "#b4b3ae", "#a3a29d", 0x3a3c40, 0xffb347),
  "06": S("Polished concrete", "concrete", "#9a9a98", "#878785", 0x2e2e34, 0xff4fd8),
  "07": S("Charcoal carpet tile", "carpet", "#686b70", "#5a5d62", 0x2c3036, 0x22e0ff),
  "11": S("Staff quarters, walnut", "planks", "#9a7a5a", "#86694c", 0x3e342b, 0xffb347),
  "12": S("Family homes, oak", "planks", "#b9a07a", "#a68d68", 0x3f4a3a, 0x7dffb0),
  "13": S("Hotel carpet", "carpet", "#8a4a52", "#743c44", 0x3a2a2e, 0xffcf6b),
  "B1": S("Dock concrete, oil-stained", "concrete", "#7d7064", "#66594d", 0x2c2a28, 0xffb347),
  "B2": S("Security floor, sealed concrete", "concrete", "#6e7178", "#5c5f66", 0x2a2c32, 0xff3b4a),
  "B3": S("Fire station epoxy, red", "concrete", "#7a5a52", "#664840", 0x2e2624, 0xff6a2a),
  "B4": S("Storage concrete", "concrete", "#787468", "#646056", 0x2c2a26, 0xffcf6b),
  "B5": S("Power station steel deck", "tile", "#5f656c", "#4f555c", 0x262a2e, 0x7dffb0),
  "B6": S("Pump room wet concrete", "concrete", "#5c6a72", "#4c5a62", 0x24302e, 0x22e0ff),
  "B7": S("Old brick, damp", "concrete", "#4e4640", "#403932", 0x2a211c, 0xff7a3a),
  "14": S("Hostel concrete", "concrete", "#8e7f6e", "#77695a", 0x30302e, 0xff4fd8),
};

/** Floors without their own entry yet get an office style picked by floor number, so no two neighbors match. */
export function floorStyle(floorId: string): FloorStyle {
  if (FLOOR_STYLES[floorId]) return FLOOR_STYLES[floorId];
  const pool = ["03", "04", "05", "06", "07"];
  const n = Number.parseInt(floorId, 10);
  return FLOOR_STYLES[pool[(Number.isNaN(n) ? 0 : n) % pool.length]];
}

/** Paint a 512 x 512 floor texture for a style (the renderer repeats it every four tiles). */
export function paintFloor(g: CanvasRenderingContext2D, s: FloorStyle, seed = 1): void {
  let r = seed * 9301 + 49297;
  const rand = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  g.fillStyle = s.base;
  g.fillRect(0, 0, 512, 512);
  g.strokeStyle = s.detail;
  g.fillStyle = s.detail;
  if (s.pattern === "marble") {
    // a real lobby floor: big polished slabs in two close tones, soft veins, hairline joints, a small dark stone set
    // where four slabs meet
    for (let ty = 0; ty < 2; ty += 1) for (let tx = 0; tx < 2; tx += 1) {
      g.globalAlpha = 1; g.fillStyle = (tx + ty) % 2 ? s.detail : s.base; g.fillRect(tx * 256, ty * 256, 256, 256);
      g.save(); g.beginPath(); g.rect(tx * 256, ty * 256, 256, 256); g.clip();
      for (let i = 0; i < 5; i += 1) {
        g.globalAlpha = 0.16 + rand() * 0.16; g.strokeStyle = i % 2 ? "#ffffff" : "#8d867c"; g.lineWidth = 1.5 + rand() * 4;
        let x = tx * 256 + rand() * 200 - 40, y = ty * 256 + rand() * 256;
        g.beginPath(); g.moveTo(x, y);
        for (let k = 0; k < 7; k += 1) { x += 20 + rand() * 40; y += (rand() - 0.5) * 60; g.lineTo(x, y); }
        g.stroke();
      }
      g.restore();
    }
    g.globalAlpha = 1; g.strokeStyle = "#8a857d"; g.lineWidth = 2;
    g.beginPath(); for (const v of [0, 256, 512]) { g.moveTo(v, 0); g.lineTo(v, 512); g.moveTo(0, v); g.lineTo(512, v); } g.stroke();
    g.fillStyle = "#4a4a52";
    for (const x of [0, 256, 512]) for (const y of [0, 256, 512]) { g.beginPath(); g.moveTo(x - 26, y); g.lineTo(x, y - 26); g.lineTo(x + 26, y); g.lineTo(x, y + 26); g.fill(); }
  } else if (s.pattern === "terrazzo") {
    // speckled chips in two tones
    for (let i = 0; i < 1400; i += 1) { g.globalAlpha = 0.5 + rand() * 0.5; g.fillStyle = rand() < 0.5 ? s.detail : "#c8b8a0"; const d = 2 + rand() * 5; g.fillRect(rand() * 512, rand() * 512, d, d); }
    g.globalAlpha = 1;
  } else if (s.pattern === "tile") {
    g.lineWidth = 3;
    for (let i = 0; i <= 512; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
  } else if (s.pattern === "carpet") {
    // office carpet tiles: 64 px squares laid quarter-turned, each with a fine directional pile, seams barely there
    for (let ty = 0; ty < 512; ty += 64) for (let tx = 0; tx < 512; tx += 64) {
      const turned = ((tx + ty) / 64) % 2 === 1;
      g.globalAlpha = 0.28;
      for (let k = 2; k < 64; k += 4) { g.beginPath(); if (turned) { g.moveTo(tx + k, ty); g.lineTo(tx + k, ty + 64); } else { g.moveTo(tx, ty + k); g.lineTo(tx + 64, ty + k); } g.lineWidth = 1; g.stroke(); }
      g.globalAlpha = 0.15; g.fillRect(tx, ty, 64, 1); g.fillRect(tx, ty, 1, 64);
    }
    g.globalAlpha = 1;
  } else if (s.pattern === "planks") {
    // long boards with staggered joints and a little grain
    g.lineWidth = 2;
    for (let y = 0; y < 512; y += 42) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(512, y); g.stroke();
      const off = rand() * 256;
      for (let x = off; x < 512; x += 256) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 42); g.stroke(); }
      g.globalAlpha = 0.35;
      for (let k = 0; k < 3; k += 1) { const gy = y + 8 + rand() * 26; g.beginPath(); g.moveTo(0, gy); g.lineTo(512, gy + (rand() - 0.5) * 6); g.stroke(); }
      g.globalAlpha = 1;
    }
  } else {
    // concrete: blotches and hairline cracks, a little worn
    for (let i = 0; i < 60; i += 1) { g.globalAlpha = 0.12 + rand() * 0.15; g.beginPath(); g.arc(rand() * 512, rand() * 512, 10 + rand() * 50, 0, Math.PI * 2); g.fill(); }
    g.globalAlpha = 0.6; g.lineWidth = 1.5;
    for (let i = 0; i < 6; i += 1) { g.beginPath(); let x = rand() * 512, y = rand() * 512; g.moveTo(x, y); for (let k = 0; k < 5; k += 1) { x += (rand() - 0.5) * 60; y += (rand() - 0.5) * 60; g.lineTo(x, y); } g.stroke(); }
    g.globalAlpha = 1;
  }
}
