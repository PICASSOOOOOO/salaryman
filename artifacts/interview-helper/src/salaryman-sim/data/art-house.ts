/**
 * The art-house style: the one look for every logo the game generates (user, Dec 17: "art house", "an entire
 * generational style"). Each mark is a small printed poster: paper or ink ground, a bold flat composition (a cropped
 * sun, a split field, stacked blocks, a brushed ring, a stripe), a serif monogram printed slightly off-register, and
 * grain. The same name and seed always paint the same mark, so a logo is stable everywhere it shows.
 */
const PAPER = ["#efe6d6", "#e8dcc4", "#f3ece0", "#141414", "#1c1a17"];
const INKS = ["#e2421f", "#2b3fa8", "#e1a92b", "#2f5d46", "#e9a6b6", "#141414", "#7a2e8c", "#0f8b8d"];
const FONTS = ['"Didot", "Bodoni 72", "Times New Roman", serif', '"Georgia", "Times New Roman", serif', '"Futura", "Avenir Next", "Helvetica Neue", sans-serif'];

function hash(s: string) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; }
function rng(seed: number) { let s = seed || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
/** One or two initials from the name: "PICASSO AI" -> "PA", "SHADOW TOWER" -> "ST". */
export function initials(name: string): string {
  const words = name.toUpperCase().replace(/[^A-Z0-9 &]/g, " ").split(/\s+/).filter((w) => w && w !== "&" && w !== "THE");
  if (!words.length) return "★";
  return (words.length === 1 ? words[0].slice(0, 1) : words[0][0] + words[1][0]);
}

/** Paint an art-house mark into a square at (x, y) of the given size. */
export function paintArtHouse(c: CanvasRenderingContext2D, x: number, y: number, size: number, name: string, seed = 0) {
  const r = rng(hash(`${name}:${seed}`));
  const pick = <T,>(a: readonly T[]) => a[Math.floor(r() * a.length)];
  const paper = pick(PAPER);
  const dark = paper === "#141414" || paper === "#1c1a17";
  const inks = INKS.filter((i) => (dark ? i !== "#141414" : true));
  const a = pick(inks); let b = pick(inks); if (b === a) b = inks[(inks.indexOf(a) + 3) % inks.length];
  const ink = dark ? "#efe6d6" : "#141414";
  const S = size, cx = x + S / 2, cy = y + S / 2;
  c.save();
  c.beginPath(); c.rect(x, y, S, S); c.clip();
  c.fillStyle = paper; c.fillRect(x, y, S, S);
  const kind = Math.floor(r() * 5);
  if (kind === 0) {
    // a cropped sun rising off one edge, a thin rule across it
    c.fillStyle = a; c.beginPath(); c.arc(x + S * (0.3 + r() * 0.4), y + S * (0.62 + r() * 0.2), S * 0.42, 0, Math.PI * 2); c.fill();
    c.fillStyle = ink; c.fillRect(x + S * 0.08, y + S * 0.7, S * 0.84, Math.max(1, S * 0.02));
  } else if (kind === 1) {
    // a field split on a diagonal in two inks
    c.fillStyle = a; c.beginPath(); c.moveTo(x, y + S); c.lineTo(x + S, y + S * (0.2 + r() * 0.3)); c.lineTo(x + S, y + S); c.closePath(); c.fill();
    c.fillStyle = b; c.beginPath(); c.arc(x + S * 0.78, y + S * 0.24, S * 0.09, 0, Math.PI * 2); c.fill();
  } else if (kind === 2) {
    // stacked blocks, Bauhaus-like
    c.fillStyle = a; c.fillRect(x + S * 0.12, y + S * 0.14, S * 0.34, S * 0.72);
    c.fillStyle = b; c.fillRect(x + S * 0.46, y + S * 0.5, S * 0.42, S * 0.36);
    c.strokeStyle = ink; c.lineWidth = Math.max(1, S * 0.015); c.strokeRect(x + S * 0.46, y + S * 0.14, S * 0.42, S * 0.36);
  } else if (kind === 3) {
    // a brushed ring left open, a single dot
    c.strokeStyle = a; c.lineCap = "round"; c.lineWidth = S * 0.11;
    const st = r() * Math.PI * 2;
    c.beginPath(); c.arc(cx, cy, S * 0.32, st, st + Math.PI * 1.7); c.stroke();
    c.fillStyle = b; c.beginPath(); c.arc(cx + Math.cos(st) * S * 0.32, cy + Math.sin(st) * S * 0.32, S * 0.05, 0, Math.PI * 2); c.fill();
  } else {
    // three bold stripes, a cut-out square
    for (let i = 0; i < 3; i++) { c.fillStyle = i === 1 ? b : a; c.fillRect(x, y + S * (0.18 + i * 0.22), S, S * 0.12); }
    c.fillStyle = paper; c.fillRect(x + S * 0.56, y + S * 0.14, S * 0.3, S * 0.3);
  }
  // the monogram, printed slightly off-register: a colored pass, then the ink pass a hair to the side
  const text = initials(name);
  const font = pick(FONTS);
  const italic = r() < 0.35 ? "italic " : "";
  c.font = `${italic}bold ${Math.round(S * (text.length > 1 ? 0.34 : 0.48))}px ${font}`;
  c.textAlign = "center"; c.textBaseline = "middle";
  const tx = cx + (kind === 2 ? S * 0.06 : 0), ty = cy - (kind === 0 ? S * 0.1 : 0);
  const off = Math.max(1, S * 0.025);
  c.fillStyle = b; c.globalAlpha = 0.85; c.fillText(text, tx + off, ty + off);
  c.globalAlpha = 1; c.fillStyle = ink; c.fillText(text, tx, ty);
  // paper grain
  const grains = Math.round(S * S * 0.06);
  for (let i = 0; i < grains; i++) { c.fillStyle = r() < 0.5 ? "rgba(0,0,0,0.10)" : "rgba(255,255,255,0.10)"; c.fillRect(x + r() * S, y + r() * S, 1, 1); }
  c.restore();
}

/** An art-house mark as a small square image (for suite signs and the YOUR SUITE panel). */
export function artHouseImage(name: string, seed = 0, size = 64): string {
  const cv = document.createElement("canvas"); cv.width = cv.height = size;
  const c = cv.getContext("2d");
  if (!c) return "";
  paintArtHouse(c, 0, 0, size, name, seed);
  return cv.toDataURL("image/webp", 0.85);
}
/** A drawn logo record (shape, colors, glyph) as a seed, so buying a new design paints a new mark. */
export const logoSeed = (l: { shape: string; fg: string; bg: string; glyph: string }) => hash(`${l.shape}${l.fg}${l.bg}${l.glyph}`) % 100000;
