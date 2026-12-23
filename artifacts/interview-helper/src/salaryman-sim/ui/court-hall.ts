/**
 * The hall SHADOW COURT is held in, painted once as pixel art at a quarter of the screen (user, Dec 23: "stylize it according
 * to our art style notes": cool indigo shade, warm lamp light, long columns, a crimson carpet). Two layers: the hall in its
 * own cool color, and how much of the judge's light reaches each pixel, tinted by the judge's mood when it is drawn.
 */
export type Hall = { w: number; h: number; base: HTMLCanvasElement; light: HTMLCanvasElement; tint: HTMLCanvasElement };
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.47);
const mix = (a: number[], b: number[], k: number) => a.map((v, i) => v + (b[i] - v) * k);
export function paintHall(W: number, H: number, floorAt: number, judgeY: number): Hall {
  const S = Math.max(3, Math.round(Math.min(W, H) / 190)), w = Math.ceil(W / S), h = Math.ceil(H / S), cx = w / 2, fy = Math.round((h * floorAt) / H), jy = (h * judgeY) / H;
  const make = () => { const c = document.createElement("canvas"); c.width = w; c.height = h; return c; };
  const base = make(), light = make(), B = new ImageData(w, h), L = new ImageData(w, h);
  const NIGHT = [9, 9, 24], STONE = [52, 50, 92], DEEP = [18, 17, 42], CARPET = [122, 26, 44], GOLD = [196, 146, 66], MOON = [92, 112, 190];
  // the columns, far to near: each side, wider and lower as they come toward you
  const cols = Array.from({ length: 5 }, (_, k) => { const p = k / 4, off = (0.19 + 0.36 * p ** 1.35) * Math.max(w, h * 1.15), cw = (0.018 + 0.05 * p ** 1.5) * Math.max(w, h * 1.1); return { off, cw, foot: fy + (h - fy) * (0.05 + 0.62 * p ** 1.7), k: p }; });
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let c: number[], l: number;
    const dx = x - cx, side = dx < 0 ? -1 : 1, ax = Math.abs(dx);
    if (y >= fy) {
      const v = (y - fy) / (h - fy), z = 1 / (v + 0.085), u = (dx / w) * z * 2.1, zz = z * 1.7, wide = Math.max(w / h, 0.8);
      const odd = (Math.floor(u * 2 + 100) + Math.floor(zz)) & 1, su = Math.abs(((u * 2 + 100) % 1) - 0.5) > 0.485 - 0.004 * z, sz = Math.abs((zz % 1) - 0.5) > 0.475 - 0.004 * z, cu = Math.abs(u) * wide;
      c = mix(DEEP, STONE, odd ? 0.42 : 0.26); if (su || sz) c = mix(c, NIGHT, 0.7);
      if (cu < 0.62) c = cu > 0.56 ? mix(CARPET, NIGHT, 0.35) : cu > 0.48 ? GOLD : cu > 0.44 ? mix(CARPET, NIGHT, 0.45) : (Math.floor(zz * 2) % 4 === 0 && Math.abs(cu - 0.22) < 0.035) || (Math.floor(zz * 2) % 4 === 2 && cu < 0.05) ? mix(GOLD, CARPET, 0.3) : CARPET;
      c = mix(c, NIGHT, 0.35 + 0.35 * v);
      const d = Math.hypot(dx / (w * 0.3), (y - fy - 2) / (h * 0.16)); l = 0.72 * Math.exp(-d * d * 0.8) + 0.12 * Math.exp(-ax / (w * 0.2)) * (1 - v);
      if (cu < 0.62) l *= 1.15;
    } else {
      // the back wall: tall moonlit windows between dark piers, brighter low down where the floor throws light back
      const t = y / fy, bay = w > h ? w * 0.085 : w * 0.17, bx = ((dx + bay * 40.5) % bay) / bay - 0.5, top = 0.2 + 0.09 * (4 * bx * bx), win = Math.abs(bx) < 0.29 && t > top && t < 0.84;
      const mull = Math.abs(bx) < 0.025 || Math.abs((t * 9) % 1) < 0.07;
      c = mix(NIGHT, DEEP, 0.5 + 0.4 * t); if (win) c = mull ? mix(c, NIGHT, 0.4) : mix(c, MOON, 0.34 * (0.35 + 0.65 * t)); else if (Math.abs(bx) > 0.44) c = mix(c, STONE, 0.22);
      if (t > 0.9) c = mix(c, STONE, t > 0.93 ? 0.3 : 0.45);
      l = 0.2 * Math.exp(-(((dx / (w * 0.2)) ** 2) + ((y - jy) / (h * 0.3)) ** 2));
    }
    for (const q of cols) {
      const n = (ax - q.off) / q.cw; if (Math.abs(n) > 1.3 || y > q.foot) continue;
      const base0 = y > q.foot - q.cw * 0.8, cap = y < q.cw * 1.4; if (Math.abs(n) > 1 && !base0 && !cap) continue;
      const m = Math.max(-1, Math.min(1, n)), round = Math.sqrt(1 - m * m), flute = base0 || cap ? 0 : 0.16 * Math.sin(m * 13), up = y / q.foot;
      c = mix(NIGHT, STONE, (0.24 + 0.5 * round + flute) * (0.55 + 0.45 * up) * (0.95 - 0.35 * q.k)); if (base0 && y < q.foot - q.cw * 0.8 + 2) c = mix(c, GOLD, 0.45);
      // lit down its inner edge by the judge
      l = Math.max(0, -m * 0.95 + 0.12 + flute) ** 1.7 * (0.75 - 0.42 * q.k) * (0.25 + 0.75 * Math.exp(-(((y - jy) / (h * 0.42)) ** 2)));
    }
    void side;
    const th = BAYER[(y & 3) * 4 + (x & 3)], i = (y * w + x) * 4;
    for (let k = 0; k < 3; k++) B.data[i + k] = Math.max(0, Math.round(c[k] / 9 + th * 0.9) * 9);
    B.data[i + 3] = 255;
    L.data[i] = L.data[i + 1] = L.data[i + 2] = 255; L.data[i + 3] = Math.max(0, Math.min(255, Math.round(l * 13 + th) * 19));
  }
  base.getContext("2d")!.putImageData(B, 0, 0); light.getContext("2d")!.putImageData(L, 0, 0);
  return { w, h, base, light, tint: make() };
}
/** Draws the hall with the judge's light on it. */
export function drawHall(g: CanvasRenderingContext2D, hall: Hall, W: number, H: number, color: string, strength: number) {
  const t = hall.tint.getContext("2d")!;
  t.globalCompositeOperation = "source-over"; t.fillStyle = color; t.fillRect(0, 0, hall.w, hall.h); t.globalCompositeOperation = "destination-in"; t.drawImage(hall.light, 0, 0);
  g.imageSmoothingEnabled = false; g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.drawImage(hall.base, 0, 0, W, H);
  g.globalCompositeOperation = "lighter"; g.globalAlpha = Math.min(1, strength); g.drawImage(hall.tint, 0, 0, W, H); g.globalAlpha = 1;
}
