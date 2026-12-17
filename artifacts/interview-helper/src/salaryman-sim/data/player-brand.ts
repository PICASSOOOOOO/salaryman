// A bought or rented suite is a business like any other (user, Dec 17): a lit sign with a logo over its door and a
// line in the directory. The logo is drawn in code like the tower's brands (shape, two colors, a glyph), generated
// from the name, re-rolled on request, or replaced by an uploaded image (shrunk to 64 px and kept with the lease).
import type { LogoShape } from "./brands";

export type DrawnLogo = { shape: LogoShape; fg: string; bg: string; glyph: string };
const SHAPES: LogoShape[] = ["circle", "diamond", "hex", "square", "triangle", "ring"];
const FG = ["#ff2fd0", "#16e6ff", "#ffb347", "#52ff8a", "#f5f0e0", "#ff5a5a", "#b48cff"];
const BG = ["#05060a", "#1a0f2a", "#0a1f24", "#241406", "#0b2412", "#2a0a14"];
const GLYPHS = "★◆●▲■✦✚⬢♠♣♦♥§¤∞Ω";

function hash(s: string) { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return h; }
/** A logo from the name; a new seed gives a new one. Seed 0 uses the name's first letter as the glyph. */
export function generateLogo(name: string, seed = 0): DrawnLogo {
  const h = hash(`${name}:${seed}`);
  const letter = (name.match(/[A-Z0-9]/i)?.[0] ?? "★").toUpperCase();
  return { shape: SHAPES[h % SHAPES.length], fg: FG[(h >>> 3) % FG.length], bg: BG[(h >>> 7) % BG.length], glyph: seed === 0 ? letter : GLYPHS[(h >>> 11) % GLYPHS.length] };
}
export const MAX_LOGO_BYTES = 24_000;
/** Accept only a small PNG/JPEG/WebP data URL. */
export const okImage = (u: unknown): u is string => typeof u === "string" && /^data:image\/(png|jpeg|webp);base64,/.test(u) && u.length <= MAX_LOGO_BYTES;
export function parseLogo(l: unknown): DrawnLogo | undefined {
  const o = l as Partial<DrawnLogo> | null;
  if (!o || !SHAPES.includes(o.shape as LogoShape) || typeof o.fg !== "string" || typeof o.bg !== "string" || typeof o.glyph !== "string") return undefined;
  return { shape: o.shape as LogoShape, fg: o.fg.slice(0, 9), bg: o.bg.slice(0, 9), glyph: o.glyph.slice(0, 2) };
}
