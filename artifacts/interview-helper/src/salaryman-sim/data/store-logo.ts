/**
 * Generated store logos (user, Dec 18: "let them upload or generate a good shop logo like a real store"): clean brand
 * marks like a real shop's: a round badge, a rounded tile, a seal, a crest or a simple symbol, in a brand color pair,
 * with a bold monogram from the name. The same name and seed always paint the same mark. Uploaded logos still win.
 */
const PAIRS: readonly (readonly [string, string])[] = [
  ["#14213d", "#ffffff"], ["#c8102e", "#ffffff"], ["#111111", "#d4af37"], ["#1f4d3a", "#f3ead8"], ["#0f7c80", "#ffffff"],
  ["#f26a21", "#111111"], ["#5b2a86", "#ffffff"], ["#f3ead8", "#111111"], ["#e10f6e", "#ffffff"], ["#ffcc00", "#111111"],
];
const SANS = '"Helvetica Neue", "Arial", sans-serif';
const SERIF = '"Georgia", "Times New Roman", serif';

function hash(s: string) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; }
function rng(seed: number) { let s = seed || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
/** One or two initials from the name: "PICASSO AI" -> "PA", "SHADOW TOWER" -> "ST". */
export function initials(name: string): string {
  const words = name.toUpperCase().replace(/[^A-Z0-9 &]/g, " ").split(/\s+/).filter((w) => w && w !== "&" && w !== "THE");
  if (!words.length) return "★";
  return (words.length === 1 ? words[0].slice(0, 1) : words[0][0] + words[1][0]);
}

/** Paint a store logo into a square at (x, y): a clean brand mark like a real shop's. */
export function paintStoreLogo(c: CanvasRenderingContext2D, x: number, y: number, size: number, name: string, seed = 0) {
  const r = rng(hash(`${name}:${seed}`));
  const [bg, fg] = PAIRS[Math.floor(r() * PAIRS.length)];
  const S = size, cx = x + S / 2, cy = y + S / 2;
  const text = initials(name);
  const kind = Math.floor(r() * 5);
  c.save();
  c.clearRect(x, y, S, S);
  const rr = (px: number, py: number, w: number, h: number, rad: number) => { c.beginPath(); c.moveTo(px + rad, py); c.arcTo(px + w, py, px + w, py + h, rad); c.arcTo(px + w, py + h, px, py + h, rad); c.arcTo(px, py + h, px, py, rad); c.arcTo(px, py, px + w, py, rad); c.closePath(); };
  const mono = (family: string, scale: number, color: string, dy = 0) => {
    c.font = `bold ${Math.round(S * (text.length > 1 ? scale * 0.72 : scale))}px ${family}`;
    c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = color; c.fillText(text, cx, cy + dy + S * 0.02);
  };
  if (kind === 0) {
    // solid round badge, bold sans monogram
    c.fillStyle = bg; c.beginPath(); c.arc(cx, cy, S * 0.46, 0, Math.PI * 2); c.fill();
    mono(SANS, 0.5, fg);
  } else if (kind === 1) {
    // rounded square app-style tile with a thin inner keyline
    c.fillStyle = bg; rr(x + S * 0.05, y + S * 0.05, S * 0.9, S * 0.9, S * 0.2); c.fill();
    c.strokeStyle = fg; c.globalAlpha = 0.5; c.lineWidth = Math.max(1, S * 0.025); rr(x + S * 0.12, y + S * 0.12, S * 0.76, S * 0.76, S * 0.14); c.stroke(); c.globalAlpha = 1;
    mono(SANS, 0.48, fg);
  } else if (kind === 2) {
    // double-ring seal with a serif initial
    c.fillStyle = fg; c.beginPath(); c.arc(cx, cy, S * 0.47, 0, Math.PI * 2); c.fill();
    c.fillStyle = bg; c.beginPath(); c.arc(cx, cy, S * 0.42, 0, Math.PI * 2); c.fill();
    c.strokeStyle = fg; c.lineWidth = Math.max(1, S * 0.02); c.beginPath(); c.arc(cx, cy, S * 0.35, 0, Math.PI * 2); c.stroke();
    mono(SERIF, 0.42, fg);
  } else if (kind === 3) {
    // crest shield, serif initial
    c.fillStyle = bg; c.beginPath();
    c.moveTo(x + S * 0.14, y + S * 0.08); c.lineTo(x + S * 0.86, y + S * 0.08); c.lineTo(x + S * 0.86, y + S * 0.5);
    c.quadraticCurveTo(x + S * 0.86, y + S * 0.82, cx, y + S * 0.95); c.quadraticCurveTo(x + S * 0.14, y + S * 0.82, x + S * 0.14, y + S * 0.5); c.closePath(); c.fill();
    c.strokeStyle = fg; c.lineWidth = Math.max(1, S * 0.03); c.stroke();
    mono(SERIF, 0.44, fg, -S * 0.04);
  } else {
    // a simple symbol in a tile: what real shops use when the name is long
    c.fillStyle = bg; rr(x + S * 0.05, y + S * 0.05, S * 0.9, S * 0.9, S * 0.12); c.fill();
    c.fillStyle = fg; const sym = Math.floor(r() * 4); c.beginPath();
    if (sym === 0) { // bolt
      c.moveTo(cx + S * 0.06, y + S * 0.16); c.lineTo(cx - S * 0.2, cy + S * 0.04); c.lineTo(cx - S * 0.01, cy + S * 0.04); c.lineTo(cx - S * 0.08, y + S * 0.84); c.lineTo(cx + S * 0.2, cy - S * 0.06); c.lineTo(cx + S * 0.01, cy - S * 0.06); c.closePath();
    } else if (sym === 1) { // leaf
      c.moveTo(cx - S * 0.26, cy + S * 0.26); c.quadraticCurveTo(cx - S * 0.3, cy - S * 0.3, cx + S * 0.28, cy - S * 0.28); c.quadraticCurveTo(cx + S * 0.3, cy + S * 0.3, cx - S * 0.26, cy + S * 0.26); c.closePath();
    } else if (sym === 2) { // diamond
      c.moveTo(cx, y + S * 0.16); c.lineTo(x + S * 0.84, cy); c.lineTo(cx, y + S * 0.84); c.lineTo(x + S * 0.16, cy); c.closePath();
    } else { // star
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, d = i % 2 ? S * 0.15 : S * 0.34; c.lineTo(cx + Math.cos(a) * d, cy + Math.sin(a) * d); } c.closePath();
    }
    c.fill();
  }
  c.restore();
}

/** A store logo as a small square image (for suite signs and the YOUR SUITE panel). */
export function storeLogoImage(name: string, seed = 0, size = 64): string {
  const cv = document.createElement("canvas"); cv.width = cv.height = size;
  const c = cv.getContext("2d");
  if (!c) return "";
  paintStoreLogo(c, 0, 0, size, name, seed);
  return cv.toDataURL("image/webp", 0.85);
}
/** A drawn logo record (shape, colors, glyph) as a seed, so buying a new design paints a new mark. */
export const logoSeed = (l: { shape: string; fg: string; bg: string; glyph: string }) => hash(`${l.shape}${l.fg}${l.bg}${l.glyph}`) % 100000;
