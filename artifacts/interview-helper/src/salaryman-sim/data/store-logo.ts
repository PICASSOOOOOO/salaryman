/**
 * Generated logos are neon signs (user, Dec 18: "neon sign, plus uploads from user brands", "do not use initials"):
 * a picture bent in glowing glass tube, never letters. Sim brands have their own designed sign; players' businesses get a
 * picture that fits their name. The same name and seed always light the same sign. Uploaded brand logos still win.
 */
import { BRAND_ICONS, FALLBACK_ICONS, PLAYER_ICONS } from "./brand-icons";
import { BRANDS } from "./brands";

const NEON = ["#ff2bd6", "#22e6ff", "#ffb02e", "#39ff8a", "#ff3b3b", "#a66bff", "#fff36b"];

function hash(s: string) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; }
function rng(seed: number) { let s = seed || 1; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }

/** Light a neon-sign logo into a square at (x, y): a sim brand's own sign, or a picture for a player's business. */
export function paintStoreLogo(c: CanvasRenderingContext2D, x: number, y: number, size: number, name: string, seed = 0) {
  const own = seed === 0 ? BRAND_ICONS[name] : undefined;
  if (own) { paintBrandSign(c, x, y, size, name, own); return; }
  // players' businesses: a picture that fits the name (never initials), lit in a neon pair from the name and seed
  const r = rng(hash(`${name}:${seed}`));
  const matched = PLAYER_ICONS.find((p) => p.words.test(name))?.icon;
  const icon = seed === 0 && matched ? matched : seed === 0 ? FALLBACK_ICONS[hash(name) % FALLBACK_ICONS.length] : [...PLAYER_ICONS.map((p) => p.icon), ...FALLBACK_ICONS][Math.floor(r() * (PLAYER_ICONS.length + FALLBACK_ICONS.length))];
  const a = NEON[Math.floor(r() * NEON.length)];
  let b2 = NEON[Math.floor(r() * NEON.length)]; if (b2 === a) b2 = NEON[(NEON.indexOf(a) + 2) % NEON.length];
  paintBrandSign(c, x, y, size, name, { ...icon, accentColor: b2 }, a);
}

/** A sim brand's own neon sign: its trade picture in glass tube, in the brand's color and an accent neon. */
function paintBrandSign(c: CanvasRenderingContext2D, x: number, y: number, S: number, name: string, icon: (typeof BRAND_ICONS)[string], color?: string) {
  const main = color ?? Object.values(BRANDS).find((b) => b.name === name)?.logo.fg ?? "#ffb02e";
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
