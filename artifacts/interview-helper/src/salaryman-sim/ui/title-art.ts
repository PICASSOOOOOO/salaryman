/**
 * The opening picture: Shadow Tower from the street, as pixel art, at the player's own time of day. The still parts are painted
 * once at about a fifth of the screen; rain, the neon sign, the windows, the elevator and the wet street move on top of that.
 */
export type Sky = "night" | "dusk" | "day";
export const skyAt = (hour: number): Sky => (hour >= 7 && hour < 17 ? "day" : (hour >= 17 && hour < 19) || (hour >= 5 && hour < 7) ? "dusk" : "night");
export type TitleArt = { w: number; h: number; still: HTMLCanvasElement; sky: Sky; street: number; tower: { x: number; w: number; top: number }; sign: { x: number; y: number; s: number }; door: { x: number; y: number; w: number; h: number }; windows: Array<[number, number, number, number]>; shaft: { x: number; y0: number; y1: number } };

/** The sign's letters, seven by seven. */
export const LETTERS: Record<string, string[]> = {
  S: [".#####.", "##...##", "##.....", ".#####.", ".....##", "##...##", ".#####."],
  A: ["..###..", ".##.##.", "##...##", "##...##", "#######", "##...##", "##...##"],
  L: ["##.....", "##.....", "##.....", "##.....", "##.....", "##.....", "#######"],
  R: ["######.", "##...##", "##...##", "######.", "##.##..", "##..##.", "##...##"],
  Y: ["##...##", "##...##", ".##.##.", "..###..", "..###..", "..###..", "..###.."],
  M: ["##...##", "###.###", "#######", "##.#.##", "##...##", "##...##", "##...##"],
  N: ["##...##", "###..##", "####.##", "##.####", "##..###", "##...##", "##...##"],
};
export const NAME = "SALARYMAN";

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => v / 16 - 0.47);
type C = [number, number, number];
const mix = (a: C, b: C, k: number): C => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const css = (c: C) => `rgb(${c.map((v) => Math.max(0, Math.min(255, Math.round(v)))).join(",")})`;
export const hash = (a: number, b: number, c = 0) => { let h = (a * 374761393 + b * 668265263 + c * 2147483647) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };

/** Top of the sky, middle, horizon; then far buildings, near buildings, the tower's wall, the pavement. */
const LOOK: Record<Sky, { sky: [C, C, C]; far: C; near: C; wall: C; band: C; dark: C; lit: number; ground: C }> = {
  night: { sky: [[10, 10, 28], [34, 24, 62], [112, 52, 84]], far: [30, 26, 58], near: [19, 17, 40], wall: [44, 40, 76], band: [66, 58, 100], dark: [20, 20, 44], lit: 0.42, ground: [26, 24, 48] },
  dusk: { sky: [[44, 36, 88], [168, 82, 104], [250, 176, 108]], far: [104, 66, 104], near: [58, 40, 78], wall: [92, 66, 98], band: [138, 96, 116], dark: [46, 36, 72], lit: 0.5, ground: [70, 52, 84] },
  day: { sky: [[96, 150, 184], [164, 200, 206], [244, 228, 196]], far: [150, 176, 184], near: [104, 128, 140], wall: [142, 138, 140], band: [186, 174, 160], dark: [70, 92, 112], lit: 0.1, ground: [128, 126, 128] },
};

export function paintTitle(W: number, H: number, hour: number): TitleArt {
  const S = Math.max(2, Math.round(Math.min(W, H * 1.1) / 190)), w = Math.ceil(W / S), h = Math.ceil(H / S), sky = skyAt(hour), L = LOOK[sky], tall = h > w;
  const still = document.createElement("canvas"); still.width = w; still.height = h;
  const g = still.getContext("2d")!, street = Math.round(h * (tall ? 0.8 : 0.79));
  // the sky, dithered between three colors, with a low cloud bank
  const im = g.createImageData(w, h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const v = Math.min(1, y / street) + BAYER[(y & 3) * 4 + (x & 3)] * 0.09, i = (y * w + x) * 4;
    const cloud = Math.sin(x * 0.045 + Math.sin(y * 0.11) * 1.6) + Math.sin(x * 0.021 - y * 0.05 + 2) > 1.05 + Math.abs(v - 0.5) * 2 ? 0.16 : 0;
    const steps = Math.round(Math.max(0, Math.min(1, v)) * 14) / 14, c = mix(steps < 0.55 ? mix(L.sky[0], L.sky[1], steps / 0.55) : mix(L.sky[1], L.sky[2], (steps - 0.55) / 0.45), L.sky[2], cloud);
    im.data[i] = c[0]; im.data[i + 1] = c[1]; im.data[i + 2] = c[2]; im.data[i + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  const box = (c: C | string, x: number, y: number, bw: number, bh: number) => { g.fillStyle = typeof c === "string" ? c : css(c); g.fillRect(Math.round(x), Math.round(y), Math.round(bw), Math.round(bh)); };
  if (sky === "night") for (let i = 0; i < 46; i++) box(i % 5 ? "#6a62a0" : "#e8e0ff", hash(i, 1) * w, hash(i, 2) * street * 0.45, 1, 1);
  // the city behind: far, then near, with a few people still up
  for (const [layer, base, col, bw] of [[0, 0.42, L.far, 13], [1, 0.3, L.near, 19]] as const) for (let x = -hash(layer, 9) * bw, k = 0; x < w; k++) {
    const b = bw * (0.7 + hash(k, layer, 3) * 0.8), t = street - street * (base * 0.45 + hash(k, layer, 4) * base), green = layer === 1 && hash(k, 7) > 0.55;
    box(col, x, t, b, street - t); box(mix(col, L.sky[2], 0.16), x, t, b, 1);
    if (hash(k, layer, 5) > 0.6) box(col, x + b * 0.4, t - 5, 1, 5);
    for (let yy = t + 3; yy < street - 3; yy += 4) for (let xx = x + 2; xx < x + b - 2; xx += 3) if (hash(Math.round(xx), Math.round(yy), layer) < L.lit * (layer ? 0.32 : 0.2)) box(layer ? "#e8b060" : mix(col, [255, 190, 110], 0.6), xx, yy, 1, 2);
    if (green) for (let xx = 0; xx < b; xx += 2) box(hash(k, xx) > 0.5 ? "#2f7a55" : "#235c46", x + xx, t - 1, 2, 2 + hash(xx, k) * 4);
    x += b + (layer ? 1 : 0);
  }
  // the tower
  const tw = Math.round(tall ? w * 0.46 : Math.min(w * 0.24, h * 0.42)), tx = Math.round(w * 0.5 - tw / 2 + (tall ? w * 0.05 : 0)), top = Math.round(h * 0.075), lobbyH = Math.round(h * 0.085), windows: TitleArt["windows"] = [];
  const set1 = Math.round(top + (street - top) * 0.2), inset = Math.round(tw * 0.14);
  const slab = (x: number, y: number, bw: number, y1: number) => {
    for (let i = 0; i < bw; i++) { const n = i / bw; box(mix(L.wall, n < 0.16 ? L.sky[2] : L.dark, n < 0.16 ? 0.24 : Math.max(0, n - 0.45) * 0.9), x + i, y, 1, y1 - y); }
    for (let yy = y + 3; yy < y1 - 2; yy += 4) {
      box(mix(L.band, L.dark, 0.25), x, yy + 2, bw, 1);
      for (let xx = x + 2; xx < x + bw - 2; xx += 3) { box(mix(L.dark, L.sky[1], 0.2 + hash(xx, yy) * 0.2), xx, yy, 2, 2); if (hash(xx, yy, 1) < L.lit) windows.push([xx, yy, 2, hash(xx, yy, 2)]); }
    }
    box(mix(L.band, L.sky[2], 0.35), x - 1, y - 1, bw + 2, 2);
  };
  slab(tx + inset, top, tw - inset * 2, set1); slab(tx, set1, tw, street - lobbyH);
  box(L.wall, tx + tw * 0.5 - 1, top - Math.round(h * 0.05), 2, Math.round(h * 0.05)); box(L.wall, tx + tw * 0.38, top - 5, tw * 0.24, 5);
  // gardens on the setbacks and spilling down a few balconies: the green the tower was promised
  const garden = (x: number, y: number, n: number, drop: number) => { for (let i = 0; i < n; i++) { const d = 2 + hash(i, y) * drop; box(["#2c7350", "#3d9460", "#1f5a42"][i % 3], x + i, y - 1 - hash(i, 3) * 2, 1, d); if (hash(i, y, 8) > 0.86) box("#ff8fb0", x + i, y - 1, 1, 1); } };
  garden(tx, set1, inset, 9); garden(tx + tw - inset, set1, inset, 12);
  for (const [f, a, n] of [[0.42, 0.56, 0.3], [0.63, 0.7, 0.3], [0.78, 0.5, 0.26]] as const) { const y = Math.round(set1 + (street - set1) * f); box(L.band, tx + tw * a, y, tw * n, 2); garden(Math.round(tx + tw * a), y, Math.round(tw * n), 8); }
  // the glass elevator shaft up the right-hand side
  const shaft = { x: tx + tw - 5, y0: set1 + 5, y1: street - lobbyH - 3 }; box(mix(L.dark, L.sky[1], 0.35), shaft.x, shaft.y0, 3, shaft.y1 - shaft.y0);
  // the lobby: tall glass, warm inside, the doors in the middle
  const ly = street - lobbyH; box("#2a1a1c", tx - 3, ly - 2, tw + 6, lobbyH + 2); box("#c8973f", tx - 4, ly - 3, tw + 8, 1);
  for (let x = tx - 1; x < tx + tw + 1; x++) for (let y = ly + 1; y < street; y++) { const n = Math.abs(x - (tx + tw / 2)) / (tw / 2), v = (y - ly) / lobbyH + BAYER[(y & 3) * 4 + (x & 3)] * 0.3; box(mix(sky === "day" ? [226, 190, 140] : [255, 196, 108], [150, 70, 40], Math.max(0, Math.min(1, n * 0.55 + (1 - v) * 0.4))), x, y, 1, 1); }
  for (let x = tx - 1; x < tx + tw + 1; x += 6) box("#3a2422", x, ly, 1, lobbyH);
  const door = { w: Math.max(9, Math.round(tw * 0.2)), h: Math.round(lobbyH * 0.78), x: 0, y: 0 }; door.x = Math.round(tx + tw / 2 - door.w / 2); door.y = street - door.h;
  box("#fff0c4", door.x, door.y, door.w, door.h); box("#7a1f30", door.x - 2, door.y - 2, door.w + 4, 2); box("#c8973f", door.x + door.w / 2, door.y, 1, door.h);
  // the sidewalk, the steps, two lamps, a vending machine and a parked scooter
  for (let y = street; y < h; y++) { const v = (y - street) / (h - street); box(mix(L.ground, sky === "day" ? [92, 92, 100] : [8, 8, 22], v), 0, y, w, 1); }
  box(mix(L.band, L.dark, 0.35), 0, street, w, 1); box(mix(L.band, L.sky[2], 0.3), door.x - 5, street, door.w + 10, 1);
  for (const x of [tx - Math.round(tw * 0.32), tx + tw + Math.round(tw * 0.26)]) { box("#14101c", x, street - 24, 1, 24); box("#14101c", x - 2, street - 25, 5, 1); box(sky === "day" ? "#e8dcc0" : "#ffe2a0", x - 1, street - 24, 3, 2); }
  const vx = tx + tw + 5; box("#5a1622", vx, street - 11, 7, 11); box(sky === "day" ? "#c8e8e8" : "#8ff6ff", vx + 1, street - 9, 4, 5); box("#c8973f", vx, street - 11, 7, 1);
  // a parked scooter: two wheels, a rounded tail, a tall front shield, a headlight
  const sx = tx - 17, sc = sky === "day" ? "#d8b23a" : "#c49a34", dk = "#14101c";
  for (const x of [sx + 1, sx + 10]) { box(dk, x, street - 3, 3, 3); box("#8a8494", x + 1, street - 2, 1, 1); }
  box(sc, sx, street - 6, 6, 3); box(sc, sx + 5, street - 4, 5, 1); box(sc, sx + 9, street - 9, 2, 6); box("#2a1a1c", sx, street - 7, 6, 1); box(dk, sx + 8, street - 10, 3, 1); box("#fff0c4", sx + 11, street - 8, 1, 2);
  // the crossing in front of the doors, wider as it comes toward you
  for (let y = street + 4; y < h; y++) { const v = (y - street) / (h - street), half = door.w * (0.9 + v * 2.4), cx = door.x + door.w / 2; if (Math.floor(v ** 0.75 * 9) % 2) continue; box(mix(L.ground, sky === "day" ? [236, 230, 214] : [150, 140, 180], sky === "day" ? 0.5 : 0.24 * (1 - v * 0.5)), cx - half, y, half * 2, 1); }
  // room for the neon sign down the tower's left edge
  const run = street - lobbyH - set1 - 8, s = Math.max(1, Math.floor(run / (NAME.length * 8.6))), signX = tx - Math.round(3.5 * s) + 2, sign = { x: signX, y: set1 + 4 + Math.max(0, Math.round((run - NAME.length * 8.6 * s) / 2)), s };
  const bw = 7 * s + 4, bh = Math.round(NAME.length * 8.6 * s) + 4;
  box("#c8973f", sign.x - 3, sign.y - 4, bw + 2, bh + 2); box("#10080f", sign.x - 2, sign.y - 3, bw, bh);
  for (const k of [0.15, 0.85]) box("#3a2422", sign.x + bw - 2, sign.y + bh * k, 5, 2);
  // nobody's window shines through the sign
  const seen = windows.filter(([x, y]) => x > sign.x + bw || x < sign.x - 4 || y < sign.y - 5 || y > sign.y + bh);
  return { w, h, still, sky, street, tower: { x: tx, w: tw, top }, sign, door, windows: seen, shaft };
}

/** One frame: `t` is seconds since it opened, `open` is how far the doors have slid (0 to 1). */
export function drawTitle(g: CanvasRenderingContext2D, a: TitleArt, t: number, open: number) {
  const { w, h, sky, street, sign, door } = a, dark = sky !== "day", box = (c: string, x: number, y: number, bw: number, bh: number) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), Math.round(bw), Math.round(bh)); };
  g.globalCompositeOperation = "source-over"; g.globalAlpha = 1; g.drawImage(a.still, 0, 0);
  // people switch their lights on and off
  for (const [x, y, s, r] of a.windows) { if (hash(Math.floor(t / 5 + r * 40), Math.round(r * 9999)) > 0.94) continue; box(r > 0.93 ? "#8ff6ff" : r > 0.86 ? "#ff9ac0" : r > 0.4 ? "#ffcf7a" : "#e09a4a", x, y, s, 2); }
  // the elevator goes up, waits, comes down
  const lap = (t / 9) % 2, up = Math.min(1, Math.max(0, (lap < 1 ? lap : 2 - lap) * 1.3 - 0.15)); box("#fff0c4", a.shaft.x, a.shaft.y1 - 4 - (a.shaft.y1 - a.shaft.y0 - 4) * up, 3, 4);
  if (t % 2 < 1) box("#ff4a3a", a.tower.x + a.tower.w * 0.5 - 1, a.tower.top - h * 0.05 - 1, 2, 2);
  // the sign strikes letter by letter, then hums; the R never quite holds
  [...NAME].forEach((ch, i) => {
    const on = t - 0.15 - i * 0.11, buzz = on > 0 && on < 0.35 ? hash(Math.floor(t * 28), i) > 0.45 : on >= 0.35, tired = i === 4 && on > 1 && hash(Math.floor(t * 11), 77) > 0.93;
    const y = sign.y + Math.round(i * 8.6 * sign.s), lit = buzz && !tired;
    LETTERS[ch].forEach((row, r) => [...row].forEach((c, k) => { if (c === "#") box(lit ? (r < 3 ? "#ffd0e4" : "#ff5a9e") : "#4a1c34", sign.x + k * sign.s, y + r * sign.s, sign.s, sign.s); }));
    if (lit && dark) { g.globalCompositeOperation = "lighter"; box("rgba(255,70,140,.075)", sign.x - 7, y - 3, 7 * sign.s + 14, 7 * sign.s + 6); box("rgba(255,70,140,.05)", sign.x - 14, y - 6, 7 * sign.s + 28, 7 * sign.s + 12); g.globalCompositeOperation = "source-over"; }
  });
  // the doors slide open on the light
  const leaf = Math.round((door.w / 2) * (1 - open)); box("#a87038", door.x, door.y, leaf, door.h); box("#a87038", door.x + door.w - leaf, door.y, leaf, door.h); if (leaf > 2) { box("#e8b468", door.x + 1, door.y + 1, leaf - 2, door.h - 2); box("#e8b468", door.x + door.w - leaf + 1, door.y + 1, leaf - 2, door.h - 2); }
  if (dark) { g.globalCompositeOperation = "lighter"; for (let i = 0; i < 4; i++) box("rgba(255,170,80,.07)", door.x - 4 - i * 5, street, door.w + 8 + i * 10, 3 + i * 3); g.globalCompositeOperation = "source-over"; }
  // the wet street gives it all back, upside down and broken by ripples
  const deep = h - street - 1;
  if (dark) for (let y = 1; y < deep; y++) { const from = street - 1 - Math.round(y * 1.7); if (from < 0) break; g.globalAlpha = 0.5 * (1 - y / deep) + 0.08; g.drawImage(g.canvas, 0, from, w, 1, Math.round(Math.sin(y * 0.9 + t * 2.2) * (0.6 + y * 0.05)), street + y, w, 1); }
  g.globalAlpha = 1;
  walker(g, a, t, open);
  if (dark) for (let i = 0; i < Math.round((w * h) / 420); i++) {
    const sp = 60 + hash(i, 5) * 70, y = (hash(i, 6) * h + t * sp) % (h + 8) - 8, x = (hash(i, 7) * (w + 30) - t * 9 + 9999 * (w + 30)) % (w + 30) - 10;
    g.fillStyle = i % 4 ? "rgba(150,160,220,.22)" : "rgba(200,210,255,.4)"; g.fillRect(Math.round(x), Math.round(y), 1, 3 + (i % 3));
    if (i % 5 === 0) { const p = (t * 1.6 + hash(i, 8)) % 1, rx = hash(i, 9, Math.floor(t * 1.6 + hash(i, 8))) * w, ry = street + 3 + hash(i, 10) * deep; g.fillStyle = `rgba(190,200,255,${0.35 * (1 - p)})`; g.fillRect(Math.round(rx - p * 3), Math.round(ry), Math.round(1 + p * 6), 1); }
  }
}

/** You, from behind, on your way in: a dark suit, a case, and an umbrella when it rains. */
function walker(g: CanvasRenderingContext2D, a: TitleArt, t: number, open: number) {
  const k = Math.max(1, Math.round(a.h / 230)), deep = a.h - a.street, x = Math.round(a.door.x + a.door.w / 2 - 3 * k), foot = Math.round(a.street + deep * (0.62 - 0.5 * open)), step = open > 0 ? Math.sin(t * 11) : 0;
  const box = (c: string, bx: number, by: number, bw: number, bh: number) => { g.fillStyle = c; g.fillRect(x + bx * k, foot - by * k, bw * k, bh * k); };
  g.fillStyle = "rgba(0,0,0,.35)"; g.fillRect(x - k, foot, 9 * k, k);
  const lift = (n: number) => (n > 0.3 ? 1 : 0);
  box("#0c0a14", 1, 6 - lift(step), 2, 6 - lift(step)); box("#0c0a14", 4, 6 - lift(-step), 2, 6 - lift(-step)); box("#0c0a14", 3, 7, 1, 2);
  // the jacket, its vent, and the light of the lobby along both shoulders
  box("#25234a", 0, 15, 7, 9); box("#17152e", 3, 9, 1, 3); box("#25234a", 7, 14, 1, 6); box("#25234a", -1, 14, 1, 6);
  box(a.sky === "day" ? "#3a3868" : "#c07a4a", 0, 15, 7, 1); box(a.sky === "day" ? "#3a3868" : "#8a5648", 7, 14, 1, 3); box(a.sky === "day" ? "#3a3868" : "#8a5648", -1, 14, 1, 3);
  box("#e8e0d0", 2, 16, 3, 1); box("#d8a880", 2, 17, 3, 1); box("#1f1418", 1, 22, 5, 5); box("#4a3230", 1, 22, 5, 1); box("#d8a880", 0, 20, 1, 1); box("#d8a880", 6, 20, 1, 1);
  box("#d8a880", 7, 8, 1, 1); box("#6d3a22", 6, 7, 5, 4); box("#c8973f", 8, 7, 1, 1);
  if (a.sky !== "day") {
    // a crimson umbrella, wet along the top
    box("#0c0a14", -1, 26, 1, 14); box("#d8a880", -1, 12, 1, 1);
    box("#8a2436", -7, 27, 17, 2); box("#8a2436", -5, 29, 13, 2); box("#8a2436", -2, 31, 7, 1); box("#c8485a", -4, 30, 4, 1); box("#c8485a", -2, 31, 3, 1); box("#0c0a14", 1, 32, 1, 1);
    for (const n of [-7, -2, 3, 8]) box("#5a1424", n, 26, 2, 1);
  }
}
