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
};

const S = (name: string, pattern: FloorPattern, base: string, detail: string, wall: number, trim: number): FloorStyle => ({ name, pattern, base, detail, wall, trim });

export const FLOOR_STYLES: Record<string, FloorStyle> = {
  "01": S("Lobby marble", "marble", "#b8a48c", "#d8c6ac", 0x4a3a32, 0x22e0ff),
  "02": S("Mezzanine terrazzo", "terrazzo", "#a39684", "#7a6c5a", 0x4a3f36, 0xffb347),
  "03": S("Terracotta tile", "tile", "#a8684a", "#8f5740", 0x323a48, 0x22e0ff),
  "04": S("Olive carpet", "carpet", "#8f8a5c", "#7d784e", 0x34413a, 0x7dffb0),
  "05": S("Sandstone tile", "tile", "#b2a48a", "#9d9076", 0x4a4234, 0xffb347),
  "06": S("Warm concrete", "concrete", "#958675", "#807262", 0x2e2e34, 0xff4fd8),
  "07": S("Ochre tile", "tile", "#b08a4e", "#987540", 0x2c3e40, 0x22e0ff),
  "11": S("Staff quarters, walnut", "planks", "#9a7a5a", "#86694c", 0x3e342b, 0xffb347),
  "12": S("Family homes, oak", "planks", "#b9a07a", "#a68d68", 0x3f4a3a, 0x7dffb0),
  "13": S("Hotel carpet", "carpet", "#8a4a52", "#743c44", 0x3a2a2e, 0xffcf6b),
  "B1": S("Dock concrete, oil-stained", "concrete", "#7d7064", "#66594d", 0x2c2a28, 0xffb347),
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
    // big slabs with soft veins
    g.lineWidth = 2;
    for (let i = 0; i < 14; i += 1) {
      g.globalAlpha = 0.5;
      g.beginPath();
      let x = rand() * 512, y = rand() * 512;
      g.moveTo(x, y);
      for (let k = 0; k < 6; k += 1) { x += (rand() - 0.3) * 90; y += (rand() - 0.5) * 60; g.lineTo(x, y); }
      g.stroke();
    }
    g.globalAlpha = 1;
    g.strokeStyle = "#9097a3"; g.lineWidth = 2;
    g.strokeRect(1, 1, 510, 510); g.beginPath(); g.moveTo(256, 0); g.lineTo(256, 512); g.moveTo(0, 256); g.lineTo(512, 256); g.stroke();
  } else if (s.pattern === "terrazzo") {
    // speckled chips in two tones
    for (let i = 0; i < 1400; i += 1) { g.globalAlpha = 0.5 + rand() * 0.5; g.fillStyle = rand() < 0.5 ? s.detail : "#c8b8a0"; const d = 2 + rand() * 5; g.fillRect(rand() * 512, rand() * 512, d, d); }
    g.globalAlpha = 1;
  } else if (s.pattern === "tile") {
    g.lineWidth = 3;
    for (let i = 0; i <= 512; i += 64) { g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.moveTo(0, i); g.lineTo(512, i); g.stroke(); }
  } else if (s.pattern === "carpet") {
    // a woven diamond repeat
    g.lineWidth = 2; g.globalAlpha = 0.7;
    for (let y = 0; y < 512; y += 32) for (let x = (y / 32) % 2 ? 16 : 0; x < 512; x += 32) { g.beginPath(); g.moveTo(x + 16, y); g.lineTo(x + 32, y + 16); g.lineTo(x + 16, y + 32); g.lineTo(x, y + 16); g.closePath(); g.stroke(); }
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
