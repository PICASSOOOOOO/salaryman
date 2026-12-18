/**
 * Every sim brand's logo is a neon sign of its trade (user, Dec 18). Players' businesses carry their own uploaded
 * logos (user: "what you are doing doesn't apply to users"); the owner's office carries the SALARYMAN logo.
 */
import { BRAND_ICONS } from "./brand-icons";
import { BRANDS } from "./brands";


/** Light a sim brand's neon sign into a square at (x, y). Players' businesses use their own logos, never this. */
export function paintStoreLogo(c: CanvasRenderingContext2D, x: number, y: number, size: number, name: string) {
  const own = BRAND_ICONS[name];
  if (own) paintBrandSign(c, x, y, size, name, own);
}

/** A sim brand's own neon sign: its trade picture in glass tube, in the brand's color and an accent neon. */
function paintBrandSign(c: CanvasRenderingContext2D, x: number, y: number, S: number, name: string, icon: (typeof BRAND_ICONS)[string]) {
  const main = Object.values(BRANDS).find((b) => b.name === name)?.logo.fg ?? "#ffb02e";
  const k = S / 100, w = 4.2;
  c.save();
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
export function storeLogoImage(name: string, size = 64): string {
  const cv = document.createElement("canvas"); cv.width = cv.height = size;
  const c = cv.getContext("2d");
  if (!c) return "";
  paintStoreLogo(c, 0, 0, size, name);
  return cv.toDataURL("image/webp", 0.85);
}
/** A drawn logo record (shape, colors, glyph) as a seed, so buying a new design paints a new mark. */
