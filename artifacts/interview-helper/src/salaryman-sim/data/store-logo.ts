/**
 * Generated shop logos are neon signs (user, Dec 18: "neon sign, plus uploads from user brands"): the shop's initials
 * bent in glowing glass tube inside a tube frame (circle, rounded box, arch or underline), one or two neon colors on
 * a transparent ground. The same name and seed always light the same sign. Uploaded brand logos still win.
 */
import { BRAND_ICONS } from "./brand-icons";
import { BRANDS } from "./brands";

const NEON = ["#ff2bd6", "#22e6ff", "#ffb02e", "#39ff8a", "#ff3b3b", "#a66bff", "#fff36b"];
const TUBE = '"Futura", "Avenir Next", "Helvetica Neue", "Arial", sans-serif';
const SCRIPT = '"Brush Script MT", "Snell Roundhand", "Segoe Script", cursive';

function hash(s: string) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; }
function rng(seed: number) { let s = seed || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
/** One or two initials from the name: "PICASSO AI" -> "PA", "SHADOW TOWER" -> "ST". */
export function initials(name: string): string {
  const words = name.toUpperCase().replace(/[^A-Z0-9 &]/g, " ").split(/\s+/).filter((w) => w && w !== "&" && w !== "THE");
  if (!words.length) return "★";
  return (words.length === 1 ? words[0].slice(0, 1) : words[0][0] + words[1][0]);
}

/** Light a neon-sign logo into a square at (x, y). */
export function paintStoreLogo(c: CanvasRenderingContext2D, x: number, y: number, size: number, name: string, seed = 0) {
  const icon = seed === 0 ? BRAND_ICONS[name] : undefined;
  if (icon) { paintBrandSign(c, x, y, size, name, icon); return; }
  const r = rng(hash(`${name}:${seed}`));
  const a = NEON[Math.floor(r() * NEON.length)];
  let b = NEON[Math.floor(r() * NEON.length)]; if (b === a) b = NEON[(NEON.indexOf(a) + 2) % NEON.length];
  const S = size, cx = x + S / 2, cy = y + S / 2;
  const text = initials(name);
  const frame = Math.floor(r() * 4);
  const script = r() < 0.35;
  const w = Math.max(1.2, S * 0.035);
  c.save();
  c.clearRect(x, y, S, S);
  c.lineCap = "round"; c.lineJoin = "round";
  // a tube: a wide colored glow, then the colored glass, then a pale hot core
  const tube = (color: string, draw: () => void) => {
    c.shadowColor = color; c.strokeStyle = color;
    c.shadowBlur = S * 0.18; c.lineWidth = w * 1.6; c.globalAlpha = 0.55; draw();
    c.shadowBlur = S * 0.07; c.lineWidth = w; c.globalAlpha = 1; draw();
    c.shadowBlur = 0; c.strokeStyle = "rgba(255,255,255,0.85)"; c.lineWidth = Math.max(0.6, w * 0.35); draw();
  };
  const rr = (px: number, py: number, rw: number, rh: number, rad: number) => { c.beginPath(); c.moveTo(px + rad, py); c.arcTo(px + rw, py, px + rw, py + rh, rad); c.arcTo(px + rw, py + rh, px, py + rh, rad); c.arcTo(px, py + rh, px, py, rad); c.arcTo(px, py, px + rw, py, rad); c.closePath(); };
  let ty = cy;
  if (frame === 0) tube(b, () => { c.beginPath(); c.arc(cx, cy, S * 0.42, 0, Math.PI * 2); c.stroke(); });
  else if (frame === 1) tube(b, () => { rr(x + S * 0.1, y + S * 0.18, S * 0.8, S * 0.64, S * 0.12); c.stroke(); });
  else if (frame === 2) { tube(b, () => { c.beginPath(); c.moveTo(x + S * 0.12, y + S * 0.86); c.lineTo(x + S * 0.12, cy); c.arc(cx, cy, S * 0.38, Math.PI, 0); c.lineTo(x + S * 0.88, y + S * 0.86); c.stroke(); }); ty = cy + S * 0.08; }
  else { tube(b, () => { c.beginPath(); c.moveTo(x + S * 0.16, y + S * 0.76); c.lineTo(x + S * 0.84, y + S * 0.76); c.stroke(); c.beginPath(); c.arc(x + S * 0.84, y + S * 0.24, S * 0.04, 0, Math.PI * 2); c.stroke(); }); ty = cy - S * 0.04; }
  const px = Math.round(S * (text.length > 1 ? 0.38 : 0.5) * (script ? 1.15 : 1));
  c.font = `${script ? "italic " : ""}${px}px ${script ? SCRIPT : TUBE}`;
  c.textAlign = "center"; c.textBaseline = "middle";
  tube(a, () => c.strokeText(text, cx, ty + S * 0.02));
  c.restore();
}

/** A sim brand's own neon sign: its trade picture in glass tube, in the brand's color and an accent neon. */
function paintBrandSign(c: CanvasRenderingContext2D, x: number, y: number, S: number, name: string, icon: (typeof BRAND_ICONS)[string]) {
  const main = Object.values(BRANDS).find((b) => b.name === name)?.logo.fg ?? "#ffb02e";
  const k = S / 100, w = 4.2;
  c.save();
  c.clearRect(x, y, S, S);
  c.translate(x, y); c.scale(k, k);
  c.lineCap = "round"; c.lineJoin = "round";
  const tube = (color: string, paths: string[]) => {
    const ps = paths.map((d) => new Path2D(d));
    const pass = (stroke: string, lw: number, blur: number, alpha: number) => { c.strokeStyle = stroke; c.lineWidth = lw; c.shadowColor = color; c.shadowBlur = blur * k; c.globalAlpha = alpha; ps.forEach((p) => c.stroke(p)); };
    pass(color, w * 1.8, 18, 0.5); pass(color, w, 7, 1); pass("rgba(255,255,255,0.85)", w * 0.35, 0, 1);
  };
  if (icon.accent) tube(icon.accentColor, icon.accent);
  tube(main, icon.main);
  c.restore();
}

/** A neon-sign logo as a small square image (for suite signs and the YOUR SUITE panel). */
export function storeLogoImage(name: string, seed = 0, size = 64): string {
  const cv = document.createElement("canvas"); cv.width = cv.height = size;
  const c = cv.getContext("2d");
  if (!c) return "";
  paintStoreLogo(c, 0, 0, size, name, seed);
  return cv.toDataURL("image/webp", 0.85);
}
/** A drawn logo record (shape, colors, glyph) as a seed, so buying a new design paints a new mark. */
export const logoSeed = (l: { shape: string; fg: string; bg: string; glyph: string }) => hash(`${l.shape}${l.fg}${l.bg}${l.glyph}`) % 100000;
