import * as THREE from "three";
import type { GoodsKind } from "../data/shop-goods";

/** Many little boxes welded into one mesh with a color per corner, so a whole wall of goods is a single draw. */
export class Weld {
  p: number[] = []; n: number[] = []; c: number[] = [];
  private put(g: THREE.BufferGeometry, m: THREE.Matrix4, color: number) {
    const src = g.index ? g.toNonIndexed() : g; src.applyMatrix4(m);
    const P = src.getAttribute("position"), N = src.getAttribute("normal"), col = new THREE.Color(color);
    for (let i = 0; i < P.count; i++) { this.p.push(P.getX(i), P.getY(i), P.getZ(i)); this.n.push(N.getX(i), N.getY(i), N.getZ(i)); this.c.push(col.r, col.g, col.b); }
    src.dispose(); if (src !== g) g.dispose();
  }
  add(g: THREE.BufferGeometry, m: THREE.Matrix4, color: number) { this.put(g, m, color); }
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: number, rz = 0, rx = 0) {
    this.put(new THREE.BoxGeometry(w, h, d), new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(1, 1, 1)), color);
  }
  can(x: number, y: number, z: number, r0: number, r1: number, h: number, color: number, sides = 8, rx = 0, rz = 0) {
    this.put(new THREE.CylinderGeometry(r0, r1, h, sides), new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, rz)), new THREE.Vector3(1, 1, 1)), color);
  }
  geo() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.n, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.c, 3));
    return g;
  }
}
/** A lamp a hand's width away used to burn a wall or column to yellow: light on a surface now levels off, keeping its color. */
export function softLight(m: THREE.Material, cap: number): void {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    sh.fragmentShader = sh.fragmentShader.replace("#include <opaque_fragment>", `{ float sl = dot(outgoingLight, vec3(0.3, 0.55, 0.15)); if (sl > 0.0001) { float k = ${cap.toFixed(2)} * (1.0 - exp(-sl / ${cap.toFixed(2)})) / sl; outgoingLight = mix(vec3(sl), outgoingLight, 0.55 + 0.45 * k) * k; } }\n#include <opaque_fragment>`);
  };
}
export const solidM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0.05 });
// goods sit under their shelf's own lamp: each color carries a little of its own light
solidM.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb * 0.22;"); };
softLight(solidM, 0.85);
export const glowM = new THREE.MeshBasicMaterial({ vertexColors: true });
const OAK = 0x8a6242, OAK_D = 0x5e4230, BRASS = 0xc09a55, CREAM = 0xe9dfca, STEEL = 0x9aa3ab, WHITE = 0xf1ede2;

export const seeded = (s: number) => () => ((s = (s * 9301 + 49297) % 233280) / 233280);
const PAL: Record<string, number[]> = {
  books: [0x8c2f2f, 0x2f4f7c, 0x3f6b4a, 0xc7a14a, 0x5b3a68, 0xd9cdb4, 0xa8562e, 0x27404a],
  bottles: [0x8a4a1c, 0x3f6a3a, 0xb8742a, 0x5a2a22, 0xd8b060, 0x6f8f9c], tins: [0x3f6b4a, 0xb23a2c, 0xc7a14a, 0x2c5560, 0xe0d2b0, 0x7a3a2a],
  boxes: [0xd0453a, 0xe0a83a, 0x3a7ab0, 0x4a9a62, 0xf0e4cc, 0xe07a3a, 0x8a4a8a], medicine: [WHITE, 0x6fbf9a, 0x4aa0b0, 0xe8e0d0, 0xd06a5a],
  garments: [0x2c3a5c, 0x5a5f68, 0x7a2c34, 0xd8cdb8, 0x3c4a3c, 0x8a6a4a, 0x35302e], shoes: [0x5a3420, 0x8a5a34, 0x2c2826, 0xb08a5c, 0x7a2c2c],
  records: [0xd0453a, 0xe0b040, 0x2f6f9c, 0xe8dcc4, 0x7a4a9a, 0x3a8a6a, 0x30303a], flowers: [0xe04a6a, 0xf0b0c4, 0xf2d24a, 0xf4efe4, 0xa05ac0, 0xe87a3a],
  paints: [0xd0453a, 0xe0b040, 0x2f6fb0, 0x4a9a62, 0xf0e4cc, 0x7a4a9a, 0xe07a3a], rugs: [0x8c2430, 0x6e1a26, 0xa8462c, 0xb89050, 0x4a2a30],
  linen: [0xe9dfca, 0xb9c4cc, 0x9aa88e, 0xd8b8a0, 0x7f8ca0], files: [0x8c6a4a, 0x4f6474, 0x6a7460, 0xa8946c, 0x7a4a3a],
};

/** One tile of shelving, 0..1 along x, its back to the wall at z=0, the goods toward +z. */
function tile(k: GoodsKind, x0: number, w: Weld, g: Weld, rnd: () => number, n: number) {
  const pick = (name: string) => PAL[name][Math.floor(rnd() * PAL[name].length)];
  const shelves = (ys: number[], wood = OAK) => { for (const y of ys) w.box(x0 + 0.5, y, 0.17, 1, 0.05, 0.3, wood); };
  const back = (c: number, h = 2.3) => w.box(x0 + 0.5, h / 2, 0.02, 1, h, 0.04, c);
  if (n % 3 === 0) w.box(x0 + 0.02, 1.15, 0.17, 0.06, 2.34, 0.32, OAK_D);
  const cap = () => { w.box(x0 + 0.5, 2.34, 0.18, 1, 0.09, 0.36, OAK_D); g.box(x0 + 0.5, 2.28, 0.3, 0.9, 0.025, 0.03, 0xffdca6); };
  const YS = [0.42, 0.98, 1.54];
  const fill = (name: string, a: { wmin: number; wmax: number; hmin: number; hmax: number; d: number; gap: number; neck?: boolean; round?: boolean }) => {
    for (const y of [0.05, ...YS]) { let x = x0 + 0.05; while (x < x0 + 0.95) { const ww = a.wmin + rnd() * (a.wmax - a.wmin); if (x + ww > x0 + 0.97) break; const h = a.hmin + rnd() * (a.hmax - a.hmin), c = pick(name);
      if (rnd() > 0.06) { if (a.round) w.can(x + ww / 2, y + 0.03 + h / 2, 0.19, ww / 2, ww / 2, h, c); else w.box(x + ww / 2, y + 0.03 + h / 2, 0.17, ww * 0.94, h, a.d, c); if (a.neck) w.can(x + ww / 2, y + 0.03 + h + 0.05, 0.19, ww * 0.16, ww * 0.2, 0.12, c); else if (a.round) w.box(x + ww / 2, y + 0.03 + h * 0.5, 0.19 + ww / 2, ww * 0.5, h * 0.35, 0.01, CREAM); }
      x += ww + a.gap; } }
  };
  switch (k) {
    case "books": back(OAK_D); shelves(YS); cap(); fill("books", { wmin: 0.05, wmax: 0.1, hmin: 0.3, hmax: 0.44, d: 0.2, gap: 0.004 }); break;
    case "files": back(OAK_D); shelves(YS); cap(); fill("files", { wmin: 0.11, wmax: 0.14, hmin: 0.36, hmax: 0.4, d: 0.24, gap: 0.01 }); break;
    case "bottles": back(0x4a2c1c); shelves(YS); cap(); fill("bottles", { wmin: 0.1, wmax: 0.13, hmin: 0.24, hmax: 0.3, d: 0.12, gap: 0.05, neck: true, round: true }); break;
    case "tins": case "noodles": back(k === "tins" ? 0x5a4030 : 0x6a2a24); shelves(YS); cap(); fill("tins", { wmin: 0.15, wmax: 0.2, hmin: 0.2, hmax: 0.32, d: 0.2, gap: 0.05, round: true }); break;
    case "boxes": back(CREAM); shelves(YS, WHITE); cap(); fill("boxes", { wmin: 0.12, wmax: 0.24, hmin: 0.18, hmax: 0.4, d: 0.24, gap: 0.02 }); break;
    case "medicine": back(0xcfe0dc); shelves(YS, WHITE); cap(); fill("medicine", { wmin: 0.09, wmax: 0.16, hmin: 0.14, hmax: 0.3, d: 0.18, gap: 0.03 }); if (n % 6 === 3) { g.box(x0 + 0.5, 2.62, 0.08, 0.36, 0.11, 0.04, 0x4adf9a); g.box(x0 + 0.5, 2.62, 0.08, 0.11, 0.36, 0.04, 0x4adf9a); } break;
    case "paints": back(CREAM); shelves(YS, WHITE); cap(); fill("paints", { wmin: 0.1, wmax: 0.14, hmin: 0.16, hmax: 0.24, d: 0.14, gap: 0.02, round: true }); break;
    case "shoes": back(0x6a4a34); shelves([0.42, 0.9, 1.38, 1.86], CREAM); cap(); for (const y of [0.45, 0.93, 1.41, 1.89]) for (const sx of [0.24, 0.72]) { const c = pick("shoes"); for (const o of [-0.07, 0.07]) { w.box(x0 + sx + o, y + 0.05, 0.2, 0.09, 0.08, 0.26, c); w.box(x0 + sx + o, y + 0.12, 0.12, 0.09, 0.1, 0.1, c); } } break;
    case "garments": back(0x6e5a48); cap(); w.box(x0 + 0.5, 1.95, 0.24, 1, 0.035, 0.035, BRASS);
      for (let i = 0; i < 7; i++) { const c = pick("garments"), x = x0 + 0.08 + i * 0.138, h = 0.95 + rnd() * 0.25; w.box(x, 1.88 - h / 2, 0.24, 0.085, h, 0.3, c); w.box(x, 1.9, 0.24, 0.05, 0.06, 0.12, 0xd8cdb8); }
      w.box(x0 + 0.5, 0.25, 0.2, 0.96, 0.06, 0.34, OAK); for (const sx of [0.25, 0.7]) for (let j = 0; j < 3; j++) w.box(x0 + sx, 0.32 + j * 0.075, 0.2, 0.32, 0.065, 0.26, pick("garments")); break;
    case "records": back(0x3c3440); cap(); for (const y of [0.55, 1.12, 1.69]) { w.box(x0 + 0.5, y - 0.02, 0.12, 1, 0.04, 0.14, OAK); for (const sx of [0.25, 0.75]) { const c = pick("records"); w.box(x0 + sx, y + 0.22, 0.1, 0.42, 0.42, 0.03, c, 0, -0.12); w.can(x0 + sx, y + 0.22, 0.125, 0.12, 0.12, 0.01, pick("records"), 12, Math.PI / 2 - 0.12); } } break;
    case "screens": back(0x3a4250); shelves([0.42, 1.1, 1.78], STEEL); cap(); [0.1, 0.45, 1.13].forEach((y, r) => { const two = r === 0; for (const sx of two ? [0.27, 0.73] : [0.5]) { const ww = two ? 0.4 : 0.72, h = two ? 0.28 : 0.52; w.box(x0 + sx, y + h / 2, 0.18, ww, h, 0.28, [0xb8ab94, 0x6a5444, 0x8a9098][Math.floor(rnd() * 3)]); g.box(x0 + sx - ww * 0.08, y + h / 2 + 0.01, 0.325, ww * 0.68, h * 0.72, 0.01, [0x6fc4e0, 0x7fd0a0, 0xe0a070, 0x9aa8e8][Math.floor(rnd() * 4)]); w.can(x0 + sx + ww * 0.39, y + h * 0.65, 0.33, 0.025, 0.025, 0.03, 0x2c2c30, 6, Math.PI / 2); } }); for (const sx of [0.2, 0.5, 0.8]) w.box(x0 + sx, 1.95, 0.18, 0.2, 0.26, 0.2, pick("boxes")); break;
    case "tools": back(0xa8804e); w.box(x0 + 0.5, 0.5, 0.17, 1, 0.06, 0.3, STEEL); for (const sx of [0.27, 0.73]) { w.box(x0 + sx, 0.26, 0.18, 0.42, 0.42, 0.28, 0xb03a2e); w.box(x0 + sx, 0.34, 0.325, 0.3, 0.03, 0.02, STEEL); w.box(x0 + sx, 0.18, 0.325, 0.3, 0.03, 0.02, STEEL); }
      for (const y of [1.05, 1.75]) for (let i = 0; i < 4; i++) { const x = x0 + 0.14 + i * 0.24, t = Math.floor(rnd() * 3), hc = [0xc0392b, 0x2c5a8c, 0xd8a030][Math.floor(rnd() * 3)]; w.box(x, y - 0.08, 0.07, 0.05, 0.28, 0.04, hc); w.box(x, y + 0.16, 0.07, t === 1 ? 0.05 : 0.04, 0.24, 0.03, STEEL); if (t === 0) w.box(x, y + 0.27, 0.07, 0.18, 0.08, 0.06, STEEL); if (t === 2) w.box(x + 0.03, y + 0.28, 0.07, 0.12, 0.05, 0.03, STEEL); } cap(); break;
    case "instruments": back(0x4a3430); cap(); if (n % 2 === 0) { const c = [0xb8602a, 0xd8a24a, 0x8c2f2f, 0x2f5a7c][Math.floor(rnd() * 4)]; for (const [yy, r] of [[0.75, 0.21], [1.03, 0.16]] as const) w.can(x0 + 0.5, yy, 0.13, r, r, 0.09, c, 14, Math.PI / 2); w.can(x0 + 0.5, 0.86, 0.18, 0.06, 0.06, 0.02, 0x1c1614, 10, Math.PI / 2); w.box(x0 + 0.5, 1.5, 0.14, 0.055, 0.8, 0.04, OAK_D); w.box(x0 + 0.5, 1.95, 0.14, 0.1, 0.16, 0.04, OAK_D); }
      else { w.box(x0 + 0.5, 0.45, 0.18, 0.8, 0.85, 0.3, 0x34303a); w.can(x0 + 0.5, 0.42, 0.34, 0.24, 0.24, 0.02, 0x7a6a5a, 14, Math.PI / 2); w.box(x0 + 0.5, 0.84, 0.335, 0.7, 0.06, 0.02, BRASS); w.box(x0 + 0.5, 1.35, 0.2, 0.92, 0.06, 0.3, 0xe8e2d0); for (let i = 0; i < 8; i++) w.box(x0 + 0.11 + i * 0.11, 1.4, 0.16, 0.04, 0.05, 0.16, 0x1c1a1c); g.box(x0 + 0.8, 0.84, 0.35, 0.03, 0.03, 0.01, 0xff5a3a); } break;
    case "lamps": back(0x54483c); shelves([0.55, 1.35], OAK); cap(); for (const y of [0.58, 1.38]) for (const sx of [0.27, 0.73]) { const c = [0xb8742a, 0x3f6b5a, 0x8c2f2f, CREAM][Math.floor(rnd() * 4)]; w.can(x0 + sx, y + 0.12, 0.18, 0.03, 0.08, 0.24, c); g.can(x0 + sx, y + 0.35, 0.18, 0.08, 0.15, 0.2, [0xffe0a0, 0xffd08a, 0xfff0cc][Math.floor(rnd() * 3)], 10); } break;
    case "flowers": back(0x5a6a50); for (const [y, z] of [[0.2, 0.3], [0.7, 0.2], [1.25, 0.12]] as const) { w.box(x0 + 0.5, y, z, 1, 0.05, 0.28, OAK); for (const sx of [0.18, 0.5, 0.82]) { w.can(x0 + sx, y + 0.12, z, 0.1, 0.075, 0.2, [0xa8562e, STEEL, CREAM][Math.floor(rnd() * 3)]); const c = pick("flowers"); for (let i = 0; i < 6; i++) { const a = i * 1.05; w.box(x0 + sx + Math.cos(a) * 0.08, y + 0.3 + rnd() * 0.1, z + Math.sin(a) * 0.07, 0.075, 0.075, 0.075, c, a); w.box(x0 + sx + Math.cos(a + 0.5) * 0.1, y + 0.24, z + Math.sin(a + 0.5) * 0.09, 0.05, 0.1, 0.04, 0x4c8a44, a); } } } break;
    case "jewels": back(0x3a2c34); shelves([0.55, 1.1, 1.65], CREAM); cap(); for (const y of [0.58, 1.13, 1.68]) for (const sx of [0.18, 0.5, 0.82]) { const t = Math.floor(rnd() * 3); w.box(x0 + sx, y + 0.04, 0.18, 0.22, 0.08, 0.22, 0x5a2230); if (t === 0) w.can(x0 + sx, y + 0.17, 0.2, 0.08, 0.08, 0.04, BRASS, 12, Math.PI / 2); else if (t === 1) w.box(x0 + sx, y + 0.12, 0.2, 0.15, 0.07, 0.08, 0xe8c05a); else { w.can(x0 + sx, y + 0.2, 0.17, 0.045, 0.09, 0.22, CREAM); w.box(x0 + sx, y + 0.16, 0.24, 0.1, 0.03, 0.02, 0xe8c05a); } } break;
    case "mirrors": back(0x6a5648); { const ov = n % 2 === 0; w.box(x0 + 0.5, 1.35, 0.06, 0.74, ov ? 1.5 : 1.1, 0.06, [BRASS, OAK_D, WHITE][n % 3]); g.box(x0 + 0.5, 1.35, 0.1, 0.6, ov ? 1.36 : 0.96, 0.01, 0x9fb4be); g.box(x0 + 0.38, 1.5, 0.108, 0.07, ov ? 1.0 : 0.65, 0.005, 0xdce8ec, -0.35); } cap(); break;
    case "salon": back(0xc8a8a0); if (n % 2 === 0) { w.box(x0 + 0.5, 1.45, 0.06, 0.78, 1.0, 0.05, BRASS); g.box(x0 + 0.5, 1.45, 0.095, 0.66, 0.88, 0.01, 0xa4b8c0); for (const sx of [0.08, 0.92]) for (const y of [1.1, 1.45, 1.8]) g.box(x0 + sx, y, 0.1, 0.07, 0.07, 0.05, 0xffe8c0); } w.box(x0 + 0.5, 0.85, 0.18, 1, 0.06, 0.34, WHITE); w.box(x0 + 0.5, 0.42, 0.15, 0.96, 0.8, 0.26, OAK); for (const sx of [0.15, 0.32, 0.72, 0.88]) w.can(x0 + sx, 0.98, 0.18, 0.035, 0.045, 0.2, pick("boxes")); break;
    case "fish": back(0x9cc0cc); w.box(x0 + 0.5, 0.4, 0.2, 1, 0.8, 0.36, 0xd8e4e8); w.box(x0 + 0.5, 0.84, 0.22, 0.98, 0.08, 0.36, 0xf4fafc, 0, 0.2); for (let i = 0; i < 4; i++) { const c = [0x9ab0b8, 0xe08a70, 0x7a98a8, 0xc8d0d0][Math.floor(rnd() * 4)]; w.box(x0 + 0.14 + i * 0.24, 0.92, 0.24, 0.11, 0.06, 0.28, c, 0, 0.2); w.box(x0 + 0.14 + i * 0.24, 0.9, 0.4, 0.16, 0.03, 0.06, c, 0, 0.2); } w.box(x0 + 0.5, 1.75, 0.05, 0.8, 0.5, 0.04, 0x24434e); g.box(x0 + 0.5, 1.85, 0.08, 0.55, 0.05, 0.01, 0xf4f0dc); g.box(x0 + 0.44, 1.72, 0.08, 0.42, 0.04, 0.01, 0xf0b090); break;
    case "rugs": back(0x5a4438); for (let i = 0; i < 4; i++) { const c = pick("rugs"), r = 0.105; w.can(x0 + 0.13 + i * 0.25, 0.95, 0.16, r, r, 1.8 + rnd() * 0.25, c, 10); for (const y of [0.35, 0.95, 1.55]) w.can(x0 + 0.13 + i * 0.25, y, 0.16, r + 0.006, r + 0.006, 0.07, 0xd8b878, 10); } break;
    case "linen": back(0x7a6654); shelves(YS); cap(); for (const y of [0.05, ...YS]) for (const sx of [0.27, 0.73]) { const c = pick("linen"); for (let j = 0; j < 4; j++) w.box(x0 + sx, y + 0.07 + j * 0.085, 0.18, 0.4, 0.075, 0.25, j % 3 === 1 ? pick("linen") : c); } break;
  }
}
const finish = (w: Weld, g: Weld, cast: boolean) => {
  const out = new THREE.Group();
  const a = new THREE.Mesh(w.geo(), solidM); a.userData.cast = cast; out.add(a);
  if (g.p.length) out.add(new THREE.Mesh(g.geo(), glowM));
  return out;
};
const YAW = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 } as const;

/** A run of stocked shelves against a wall. The prop stands on the run's first tile; the run goes east or south from it. */
export function goodsWall(k: GoodsKind, len: number, face: "n" | "s" | "e" | "w", seed: number): THREE.Group {
  const w = new Weld(), g = new Weld(), rnd = seeded(seed + 7);
  for (let i = 0; i < len; i++) tile(k, i - len / 2, w, g, rnd, i + (seed % 3));
  const out = finish(w, g, false);
  const holder = new THREE.Group(); holder.add(out);
  out.rotation.y = YAW[face];
  const mid = (len - 1) / 2, off = 0.49;
  if (face === "s" || face === "n") out.position.set(mid, 0, face === "s" ? -off : off);
  else out.position.set(face === "e" ? -off : off, 0, mid);
  return holder;
}
/** A display table with a few of the shop's things laid out on it. */
export function goodsTable(k: GoodsKind, seed: number): THREE.Group {
  const w = new Weld(), g = new Weld(), rnd = seeded(seed + 3);
  const pick = (n: string) => PAL[n][Math.floor(rnd() * PAL[n].length)];
  w.box(0, 0.74, 0, 1.5, 0.07, 0.86, OAK); w.box(0, 0.64, 0, 1.36, 0.12, 0.72, OAK_D);
  for (const x of [-0.66, 0.66]) for (const z of [-0.34, 0.34]) w.box(x, 0.32, z, 0.07, 0.64, 0.07, OAK_D);
  const Y = 0.78;
  if (k === "books" || k === "boxes" || k === "records") for (const x of [-0.5, -0.17, 0.17, 0.5]) for (const z of [-0.2, 0.2]) { const n = 1 + Math.floor(rnd() * 4), nm = k; for (let j = 0; j < n; j++) w.box(x, Y + 0.03 + j * 0.06, z, 0.24, 0.055, 0.31, pick(nm), 0); }
  else if (k === "garments") for (const x of [-0.5, 0, 0.5]) for (const z of [-0.2, 0.2]) for (let j = 0; j < 3; j++) w.box(x, Y + 0.03 + j * 0.065, z, 0.4, 0.06, 0.32, pick(k));
  else if (k === "shoes") for (const x of [-0.45, 0, 0.45]) { const c = pick(k); w.box(x, Y + 0.05, 0, 0.36, 0.1, 0.5, CREAM); for (const o of [-0.08, 0.08]) { w.box(x + o, Y + 0.15, 0.02, 0.1, 0.09, 0.3, c); w.box(x + o, Y + 0.22, -0.08, 0.1, 0.1, 0.11, c); } }
  else if (k === "flowers") for (const x of [-0.5, 0, 0.5]) { w.can(x, Y + 0.13, 0, 0.13, 0.09, 0.26, 0xa8562e); const c = pick(k); for (let i = 0; i < 9; i++) { const a = i * 0.9; w.box(x + Math.cos(a) * 0.13, Y + 0.36 + rnd() * 0.14, Math.sin(a) * 0.13, 0.09, 0.09, 0.09, i % 4 === 3 ? 0x4c8a44 : c, a); } }
  else if (k === "paints") { for (const x of [-0.55, -0.3, -0.05]) for (const z of [-0.2, 0.18]) w.can(x, Y + 0.1, z, 0.09, 0.09, 0.2, pick(k)); w.box(0.42, Y + 0.3, 0, 0.5, 0.6, 0.04, CREAM, 0, -0.25); w.box(0.36, Y + 0.32, 0.04, 0.2, 0.24, 0.02, pick(k), 0.4, -0.25); w.box(0.5, Y + 0.22, 0.05, 0.2, 0.14, 0.02, pick(k), 0, -0.25); }
  else if (k === "jewels") { w.box(0, Y + 0.05, 0, 1.3, 0.08, 0.66, 0x5a2230); for (let i = 0; i < 9; i++) w.can(-0.5 + (i % 5) * 0.25, Y + 0.12, i < 5 ? -0.15 : 0.15, 0.06, 0.06, 0.05, i % 3 === 1 ? 0xdfe6ee : 0xe8c05a, 10); }
  else if (k === "tools") for (let i = 0; i < 6; i++) { const x = -0.58 + i * 0.23; w.box(x, Y + 0.03, 0.12, 0.06, 0.05, 0.3, [0xc0392b, 0x2c5a8c, 0xd8a030][i % 3]); w.box(x, Y + 0.03, -0.16, 0.05, 0.04, 0.28, STEEL); if (i % 2) w.box(x, Y + 0.04, -0.28, 0.17, 0.06, 0.08, STEEL); }
  else if (k === "mirrors") for (const x of [-0.45, 0.05, 0.5]) { w.box(x, Y + 0.24, 0, 0.36, 0.46, 0.05, BRASS, 0, -0.2); g.box(x, Y + 0.245, 0.035, 0.29, 0.38, 0.01, 0xa8bcc4, 0, -0.2); }
  else if (k === "lamps") for (const x of [-0.45, 0.05, 0.5]) { w.can(x, Y + 0.14, 0, 0.03, 0.1, 0.28, pick("tins")); g.can(x, Y + 0.38, 0, 0.09, 0.17, 0.22, 0xffdf9e, 12); }
  return finish(w, g, true);
}
/** A small dining table laid for two, for the places where you sit. */
export function diningTable(seed: number): THREE.Group {
  const w = new Weld(), g = new Weld(), rnd = seeded(seed + 11);
  w.can(0, 0.75, 0, 0.55, 0.55, 0.05, [0xb8402e, CREAM, OAK][Math.floor(rnd() * 3)], 20); w.can(0, 0.38, 0, 0.05, 0.05, 0.72, 0x4a4a4e); w.can(0, 0.03, 0, 0.26, 0.3, 0.05, 0x4a4a4e, 14);
  for (const z of [-0.27, 0.27]) { w.can(0, 0.82, z, 0.13, 0.08, 0.1, WHITE, 12); w.can(0, 0.865, z, 0.105, 0.105, 0.012, 0xd89a4a, 12); w.box(0.2, 0.785, z, 0.015, 0.015, 0.24, OAK_D); }
  g.can(-0.2, 0.86, 0, 0.04, 0.05, 0.14, 0xffc070, 8);
  return finish(w, g, true);
}
let counterG: THREE.BufferGeometry | null = null;
/** A shop counter, one tile: panelled wood, a brass foot rail, a pale stone top. Shared by every counter tile in the tower. */
export function counterTile(): THREE.Group {
  if (!counterG) {
    const w = new Weld();
    w.box(0, 0.5, 0, 1, 1.0, 0.86, OAK); w.box(0, 0.05, 0, 1, 0.1, 0.92, OAK_D);
    for (const s of [-1, 1]) { w.box(0, 0.55, s * 0.435, 0.72, 0.6, 0.02, 0x9c7350); w.box(0, 0.55, s * 0.447, 0.6, 0.48, 0.01, 0x7a5438); w.box(0, 0.2, s * 0.5, 1, 0.035, 0.035, BRASS); }
    for (const s of [-1, 1]) w.box(s * 0.435, 0.55, 0, 0.13, 0.6, 0.72, 0x9c7350);
    w.box(0, 1.05, 0, 1.0, 0.08, 1.02, 0x9a8f7e);
    counterG = w.geo();
  }
  const out = new THREE.Group(); out.add(new THREE.Mesh(counterG, solidM)); return out;
}
