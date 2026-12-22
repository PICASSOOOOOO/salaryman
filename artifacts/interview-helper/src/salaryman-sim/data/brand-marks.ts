/**
 * Corporate brand marks for the sim's shops (user, Dec 18: Cyberpunk 2077 corporation logos as the reference: Arasaka,
 * Militech, Kang Tao, cyberpunk versions of real brands). Each brand is a flat, bold mark: a solid emblem of its trade,
 * a wordmark with its own lettering (stencil, slanted, stretched wide, outlined, stacked), a line in Chinese or Japanese
 * under it, and two or three flat colors. Content lives here; `paintBrandMark` draws it.
 */
import { BRAND_ICONS } from "./brand-icons";

export type Lettering = "stencil" | "slant" | "wide" | "outline" | "stack" | "serif";
export type MarkStyle = { bg: string; fg: string; accent: string; lettering: Lettering; sub: string; emblem: "block" | "ring" | "none" };

export const BRAND_STYLES: Record<string, MarkStyle> = {
  "LUMEN CARE CLINIC": { bg: "#f2f2ee", fg: "#0f1a14", accent: "#00b86b", lettering: "wide", sub: "光明医疗 · 24时", emblem: "block" },
  "VOLTAGE ALLEY": { bg: "#0a0a0a", fg: "#ffe600", accent: "#ffe600", lettering: "slant", sub: "电压巷 · 电子", emblem: "block" },
  "NEON NOODLE": { bg: "#d4002a", fg: "#ffffff", accent: "#ffd200", lettering: "stack", sub: "霓虹拉面", emblem: "ring" },
  "BANCO OMBRA": { bg: "#101014", fg: "#d8b45a", accent: "#d8b45a", lettering: "serif", sub: "影子银行 · 1987", emblem: "ring" },
  "IRONCLAD TOOLWORKS": { bg: "#ffcc00", fg: "#111111", accent: "#111111", lettering: "stencil", sub: "铁甲工具", emblem: "block" },
  "SHADOW SPACE": { bg: "#0b0b0f", fg: "#e8002d", accent: "#e8002d", lettering: "wide", sub: "影空间 · 地产", emblem: "none" },
  "THIRD SHIFT PHARMACY": { bg: "#123cff", fg: "#ffffff", accent: "#ff3d7f", lettering: "slant", sub: "三班药房", emblem: "block" },
  "NIGHT OWL CAFE": { bg: "#1b120c", fg: "#ff9a3c", accent: "#ff9a3c", lettering: "outline", sub: "夜枭咖啡", emblem: "ring" },
  "COMMON TABLE 67": { bg: "#f4ece0", fg: "#1b1410", accent: "#e2421f", lettering: "stack", sub: "共桌六七 · 食堂", emblem: "block" },
  "HAUS NOIR": { bg: "#111111", fg: "#f2efe8", accent: "#f2efe8", lettering: "serif", sub: "黑屋家具", emblem: "none" },
  "TIDEWATER 9": { bg: "#0a2a4a", fg: "#ffffff", accent: "#22e6ff", lettering: "slant", sub: "潮水九号 · 鲜鱼", emblem: "ring" },
  "FIX & FLUX": { bg: "#0c0c0c", fg: "#39ff8a", accent: "#39ff8a", lettering: "stencil", sub: "修理终端", emblem: "block" },
  "SIGNAL & SONS": { bg: "#e8002d", fg: "#ffffff", accent: "#111111", lettering: "wide", sub: "信号父子 · 通讯", emblem: "ring" },
  "SMOKE & AMBER": { bg: "#1a0e06", fg: "#e1a92b", accent: "#e1a92b", lettering: "serif", sub: "烟与琥珀", emblem: "none" },
  "AURUM EXCHANGE": { bg: "#0e0c08", fg: "#d8b45a", accent: "#d8b45a", lettering: "wide", sub: "黄金交易所", emblem: "ring" },
  "ELEVEN AFTER ELEVEN": { bg: "#ff6a00", fg: "#ffffff", accent: "#0b7a3b", lettering: "stack", sub: "十一点后 · 便利店", emblem: "block" },
  "STEEP": { bg: "#1f4d3a", fg: "#f3ead8", accent: "#f3ead8", lettering: "serif", sub: "沏 · 茶馆", emblem: "ring" },
  "SAVILE 69": { bg: "#0b0b0b", fg: "#f2efe8", accent: "#b0102c", lettering: "serif", sub: "六九西装", emblem: "block" },
  "LAST & LEATHER": { bg: "#3a2416", fg: "#f0d9b5", accent: "#c98a52", lettering: "serif", sub: "皮革鞋履", emblem: "ring" },
  "TONE ROW": { bg: "#120614", fg: "#ff3df2", accent: "#ff3df2", lettering: "slant", sub: "音列 · 乐器", emblem: "block" },
  "SILVERBACK MIRRORS": { bg: "#dfe3e8", fg: "#15181c", accent: "#15181c", lettering: "wide", sub: "银背镜业", emblem: "none" },
  "HALO LIGHTING": { bg: "#fff36b", fg: "#111111", accent: "#111111", lettering: "wide", sub: "光环照明", emblem: "ring" },
  "RELIC & RUST": { bg: "#2a1a10", fg: "#d98a4a", accent: "#d98a4a", lettering: "stencil", sub: "古董与锈", emblem: "ring" },
  "33 RPM": { bg: "#111111", fg: "#ffcc00", accent: "#e2421f", lettering: "stack", sub: "三十三转 · 唱片", emblem: "ring" },
  "DOG-EAR BOOKS": { bg: "#f4ece0", fg: "#2b3fa8", accent: "#2b3fa8", lettering: "serif", sub: "折角书店", emblem: "block" },
  "LOCKBOX": { bg: "#1b2a36", fg: "#ffb02e", accent: "#ffb02e", lettering: "stencil", sub: "保险柜 · 储物", emblem: "block" },
  "STATIC TV": { bg: "#0a0a1a", fg: "#22e6ff", accent: "#ff2bd6", lettering: "outline", sub: "雪花电视", emblem: "block" },
  "DEEP SLEEP": { bg: "#12153a", fg: "#c9d0ff", accent: "#ffb02e", lettering: "wide", sub: "深眠床垫", emblem: "none" },
  "BUNK 69": { bg: "#ffb02e", fg: "#111111", accent: "#111111", lettering: "stencil", sub: "六九床位 · 旅舍", emblem: "block" },
  "GLOSS": { bg: "#ffd6e8", fg: "#c2006b", accent: "#c2006b", lettering: "serif", sub: "光泽 · 美发", emblem: "none" },
  "STRAIGHT RAZOR": { bg: "#111111", fg: "#ffffff", accent: "#e8002d", lettering: "slant", sub: "直剃 · 理发", emblem: "block" },
  "SHADOW TOWER RADIO": { bg: "#0b0b0f", fg: "#ff2bd6", accent: "#22e6ff", lettering: "wide", sub: "影塔电台 · 24时", emblem: "none" },
  "RED LIGHT STUDIO": { bg: "#e8002d", fg: "#ffffff", accent: "#111111", lettering: "stack", sub: "红灯录音室", emblem: "ring" },
  "NIGHT SCHOOL": { bg: "#14213d", fg: "#e1a92b", accent: "#e1a92b", lettering: "serif", sub: "夜校", emblem: "ring" },
  "ORIGINAL PAINT": { bg: "#0e2a26", fg: "#f2efe2", accent: "#7ad6c0", lettering: "serif", sub: "オリジナル塗装", emblem: "ring" },
  "LAWYERUP": { bg: "#101a2e", fg: "#e9dcc0", accent: "#c8963c", lettering: "serif", sub: "律师事务所 · LUẬT SƯ", emblem: "ring" },
  "MILLWRIGHT & CO.": { bg: "#1c1f24", fg: "#ff9a1f", accent: "#e8e4d8", lettering: "stencil", sub: "産業機械 · B2B", emblem: "block" },
  "WEFT & WARP": { bg: "#5a1218", fg: "#f2e2c4", accent: "#d6a43a", lettering: "serif", sub: "手織り絨毯", emblem: "ring" },
  "PIGMENT": { bg: "#f4ece0", fg: "#111111", accent: "#e2421f", lettering: "outline", sub: "颜料 · 画材", emblem: "block" },
  "THE ROUND TABLE": { bg: "#1a1a1a", fg: "#e6e0d0", accent: "#e6e0d0", lettering: "serif", sub: "圆桌会议室", emblem: "none" },
  "HOT DESK": { bg: "#e2421f", fg: "#ffffff", accent: "#ffffff", lettering: "slant", sub: "共享工位", emblem: "block" },
  "QUIET HOURS": { bg: "#e8e4f5", fg: "#3a2e7a", accent: "#3a2e7a", lettering: "wide", sub: "静时 · 自习", emblem: "none" },
  "WILD BLOOM": { bg: "#0f2a14", fg: "#ff9ae0", accent: "#9ee37d", lettering: "slant", sub: "野花 · 屋顶种植", emblem: "ring" },
};

const SANS = '"Arial Black", "Helvetica Neue", Arial, sans-serif';
const SERIF = 'Didot, "Bodoni 72", Georgia, "Times New Roman", serif';
const CJK = '"Noto Sans CJK SC", "PingFang SC", "Hiragino Sans", "Microsoft YaHei", sans-serif';

/** The trade emblem drawn solid (filled shapes and heavy strokes), not as neon tube. */
function emblem(c: CanvasRenderingContext2D, name: string, x: number, y: number, s: number, st: MarkStyle) {
  const icon = BRAND_ICONS[name];
  c.save();
  if (st.emblem === "block") { c.fillStyle = st.accent; c.fillRect(x, y, s, s); }
  if (st.emblem === "ring") { c.fillStyle = st.accent; c.beginPath(); c.arc(x + s / 2, y + s / 2, s / 2, 0, Math.PI * 2); c.fill(); }
  const ink = st.emblem === "none" ? st.fg : st.bg;
  if (icon) {
    const pad = st.emblem === "none" ? 0 : s * 0.14;
    c.translate(x + pad, y + pad); c.scale((s - pad * 2) / 100, (s - pad * 2) / 100);
    c.strokeStyle = ink; c.lineWidth = 9; c.lineCap = "square"; c.lineJoin = "miter";
    for (const d of [...icon.main, ...(icon.accent ?? [])]) c.stroke(new Path2D(d));
  }
  c.restore();
}

/** The wordmark in the brand's own lettering, fitted into a box w x h with its top-left at (x, y). */
function wordmark(c: CanvasRenderingContext2D, text: string, x: number, y: number, w: number, h: number, st: MarkStyle) {
  c.save();
  c.fillStyle = st.fg; c.strokeStyle = st.fg; c.textBaseline = "alphabetic"; c.textAlign = "left";
  const lines = st.lettering === "stack" && text.includes(" ") ? text.split(" ") : [text];
  const lh = h / lines.length;
  const font = (px: number) => (st.lettering === "serif" ? `700 ${px}px ${SERIF}` : `900 ${px}px ${SANS}`);
  lines.forEach((line, i) => {
    let px = lh * 0.95; c.font = font(px);
    const tracking = st.lettering === "wide" ? 0.28 : st.lettering === "serif" ? 0.12 : 0.02;
    const measure = () => c.measureText(line).width + tracking * px * (line.length - 1);
    // stretch wide lettering horizontally, squeeze everything else to fit
    let sx = 1;
    if (st.lettering === "wide") { px = lh * 0.62; c.font = font(px); }
    while (measure() * sx > w && px > 8) { px -= 1; c.font = font(px); }
    if (st.lettering === "wide") sx = Math.min(1.6, w / measure());
    const by = y + lh * (i + 1) - lh * 0.12;
    c.save();
    c.translate(x, by);
    if (st.lettering === "slant") c.transform(1, 0, -0.28, 1, 0, 0);
    c.scale(sx, 1);
    let cx = 0;
    for (const ch of line) {
      if (st.lettering === "outline") { c.lineWidth = Math.max(1.5, px * 0.06); c.strokeText(ch, cx, 0); }
      else c.fillText(ch, cx, 0);
      cx += c.measureText(ch).width + tracking * px;
    }
    c.restore();
    // stencil: knock thin horizontal cuts through the letters
    if (st.lettering === "stencil") { c.fillStyle = st.bg; c.fillRect(x, by - px * 0.42, w, Math.max(2, px * 0.07)); c.fillStyle = st.fg; }
  });
  c.restore();
}

/** Paint a brand's full mark into a w x h panel at (x, y): emblem left, wordmark and CJK line right. */
export function paintBrandMark(c: CanvasRenderingContext2D, name: string, x: number, y: number, w: number, h: number) {
  const st = BRAND_STYLES[name];
  if (!st) return false;
  c.save();
  c.fillStyle = st.bg; c.fillRect(x, y, w, h);
  const pad = h * 0.1;
  const es = st.emblem === "none" ? h * 0.62 : h - pad * 2;
  emblem(c, name, x + pad, y + (h - es) / 2, es, st);
  const tx = x + pad * 2 + es, tw = w - (tx - x) - pad;
  wordmark(c, name, tx, y + pad, tw * 0.95, h * 0.56, st);
  // a rule and the line in Chinese under the name
  c.fillStyle = st.accent === st.bg ? st.fg : st.accent; c.fillRect(tx, y + h * 0.7, tw, Math.max(2, h * 0.018));
  c.fillStyle = st.fg; c.font = `700 ${Math.round(h * 0.14)}px ${CJK}`; c.textBaseline = "top"; c.textAlign = "left";
  c.fillText(st.sub, tx, y + h * 0.75);
  c.restore();
  return true;
}

/** Just the emblem, square, for small places (floating sign tags, the directory). */
export function paintBrandEmblem(c: CanvasRenderingContext2D, name: string, x: number, y: number, s: number) {
  const st = BRAND_STYLES[name];
  if (!st) return false;
  c.save(); c.fillStyle = st.bg; c.fillRect(x, y, s, s); c.restore();
  emblem(c, name, x + s * 0.08, y + s * 0.08, s * 0.84, st.emblem === "none" ? { ...st, emblem: "block", accent: st.fg } : st);
  return true;
}
export function brandEmblemImage(name: string, size = 96): string {
  const cv = document.createElement("canvas"); cv.width = cv.height = size;
  const c = cv.getContext("2d");
  return c && paintBrandEmblem(c, name, 0, 0, size) ? cv.toDataURL("image/png") : "";
}
