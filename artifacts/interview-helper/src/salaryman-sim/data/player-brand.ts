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

/**
 * The logo the player uploaded for their business in the app (the brand kit, `GET /api/workspace/brand-kit`), shrunk
 * to a 64 px data URL so it can hang over a suite door (user, Dec 17: "use the org's uploaded logo"). Null when there
 * is none or it cannot be read.
 */
export async function loadBrandLogo(fetcher: (path: string) => Promise<Response>): Promise<{ company: string; image: string } | null> {
  try {
    const r = await fetcher("api/workspace/brand-kit");
    if (!r.ok) return null;
    const kit = (await r.json()) as { companyName?: unknown; logoUrl?: unknown };
    const url = typeof kit.logoUrl === "string" ? kit.logoUrl.trim() : "";
    if (!url) return null;
    const image = await squareLogo(url);
    return image ? { company: typeof kit.companyName === "string" ? kit.companyName.trim() : "", image } : null;
  } catch {
    return null;
  }
}
/** Any image URL as a 64 px square data URL for a suite sign, or null. */
export async function squareLogo(url: string): Promise<string | null> {
  try {
    const bmp = await createImageBitmap(await (await fetch(url, { credentials: "include" })).blob());
    const c = document.createElement("canvas"); c.width = c.height = 64;
    const g = c.getContext("2d"); if (!g) return null;
    const s = Math.min(bmp.width, bmp.height);
    g.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, 0, 0, 64, 64);
    const image = c.toDataURL("image/webp", 0.85);
    return okImage(image) ? image : null;
  } catch {
    return null;
  }
}
/** The SALARYMAN logo (the app icon) hangs over the owner's own office (user, Dec 18: "use the salaryman logo for my office"). */
export const SITE_LOGO_URL = "/icon-192.png";
export const isHouseBusiness = (name: string | undefined) => !!name && /picasso|salaryman|pablo corp/i.test(name);
/** The brand kit's logo belongs on a suite named after its company (or on any suite, if the kit names none). */
export const brandFits = (company: string, suiteName: string | undefined) => !company || !suiteName || company.toUpperCase() === suiteName.toUpperCase();
