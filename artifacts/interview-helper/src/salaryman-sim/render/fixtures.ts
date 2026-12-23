import * as THREE from "three";
import { glowM, seeded, softLight, solidM, Weld } from "./goods";

/**
 * The hall's own furniture (user, Dec 22-23: "we need to upgrade our art"): sofas, benches, planting beds, columns, the
 * lobby fountain and the wall machines, each welded into one or two meshes so a full hall stays cheap to draw.
 */
export const leafM = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
const STONE = 0xa39b8d, STONE_D = 0x7b7469, BRASS = 0xc09a55, OAK = 0x8a6242, OAK_D = 0x5e4230, CREAM = 0xe9dfca, STEEL = 0x9aa3ab, INK = 0x34343c;
const VELVET = [[0x8a3040, 0xa84454], [0x3f6b5a, 0x558a74], [0xa8743a, 0xc48e50], [0x3c5878, 0x527498]] as const;

const put = (...welds: Array<[Weld, THREE.Material]>): THREE.Group => {
  const g = new THREE.Group();
  for (const [w, m] of welds) if (w.p.length) g.add(new THREE.Mesh(w.geo(), m));
  return g;
};
const label = (text: string, w: number, h: number, bg: string, fg: string, font = "bold 40px Georgia, serif"): THREE.Mesh => {
  const cv = document.createElement("canvas"); cv.width = 512; cv.height = Math.round((512 * h) / w);
  const c = cv.getContext("2d");
  if (c) { c.fillStyle = bg; c.fillRect(0, 0, cv.width, cv.height); c.fillStyle = fg; c.font = font; c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(text, cv.width / 2, cv.height / 2, cv.width - 30); }
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv) }));
};

/** A velvet sofa for two on brass feet: arms, seat and back cushions, a throw pillow. `south` has its back to the south. */
export function sofaModel(south: boolean, seed: number): THREE.Group {
  const w = new Weld(), [c, hi] = VELVET[seed % VELVET.length];
  w.box(0, 0.26, 0, 2.3, 0.24, 0.92, c); w.box(0, 0.62, -0.38, 2.3, 0.66, 0.2, c);
  for (const x of [-1.08, 1.08]) { w.box(x, 0.46, 0.02, 0.2, 0.44, 0.94, c); w.can(x, 0.68, 0.02, 0.11, 0.11, 0.94, hi, 8, Math.PI / 2); }
  for (const x of [-0.49, 0.49]) { w.box(x, 0.45, 0.06, 0.94, 0.17, 0.74, hi); w.box(x, 0.76, -0.24, 0.92, 0.44, 0.16, hi, 0, -0.14); }
  w.box(0.74, 0.68, -0.08, 0.36, 0.34, 0.13, CREAM, 0.2, -0.3);
  for (const x of [-1.02, 1.02]) for (const z of [-0.36, 0.36]) w.box(x, 0.07, z, 0.07, 0.14, 0.07, BRASS);
  const g = put([w, solidM]); if (south) g.rotation.y = Math.PI; const out = new THREE.Group(); out.add(g); return out;
}
export function armchairModel(seed: number): THREE.Group {
  const w = new Weld(), [c, hi] = VELVET[(seed + 2) % VELVET.length];
  w.box(0, 0.26, 0, 0.92, 0.22, 0.86, c); w.box(0, 0.66, -0.34, 0.92, 0.74, 0.18, c, 0, -0.08); w.box(0, 0.45, 0.06, 0.62, 0.16, 0.7, hi); w.box(0, 0.78, -0.22, 0.6, 0.42, 0.12, hi, 0, -0.12);
  for (const x of [-0.4, 0.4]) { w.box(x, 0.5, 0.02, 0.15, 0.4, 0.84, c); for (const z of [-0.33, 0.33]) w.box(x, 0.07, z, 0.06, 0.14, 0.06, BRASS); }
  return put([w, solidM]);
}
/** A slatted oak bench on stone blocks, three tiles long. */
export function benchModel(): THREE.Group {
  const w = new Weld();
  for (const x of [-1.15, 1.15]) w.box(x, 0.2, 0, 0.34, 0.4, 0.66, STONE);
  for (let i = 0; i < 5; i++) w.box(0, 0.44, -0.3 + i * 0.15, 2.95, 0.06, 0.12, i % 2 ? OAK : 0x9c7350);
  for (let i = 0; i < 3; i++) w.box(0, 0.62 + i * 0.16, -0.38 - i * 0.03, 2.95, 0.11, 0.05, OAK, 0, -0.15);
  for (const x of [-1.15, 0, 1.15]) w.box(x, 0.7, -0.44, 0.06, 0.6, 0.05, BRASS, 0, -0.15);
  return put([w, solidM]);
}
export function lowTableModel(seed: number): THREE.Group {
  const w = new Weld(), g = new Weld();
  w.box(0, 0.4, 0, 1.5, 0.07, 0.86, OAK); w.box(0, 0.16, 0, 1.3, 0.04, 0.68, OAK_D);
  for (const x of [-0.66, 0.66]) for (const z of [-0.34, 0.34]) w.box(x, 0.19, z, 0.06, 0.38, 0.06, BRASS);
  w.box(-0.4, 0.46, 0.1, 0.34, 0.03, 0.44, 0xb0402e, 0, 0); w.box(-0.36, 0.49, 0.06, 0.32, 0.03, 0.42, 0x3c5878); // magazines
  w.can(0.3, 0.5, -0.1, 0.07, 0.05, 0.13, CREAM); w.can(0.3, 0.57, -0.1, 0.058, 0.058, 0.01, 0x5a3420);
  if (seed % 2) { w.can(0.56, 0.54, 0.18, 0.05, 0.08, 0.2, 0x3f6b5a); g.can(0.56, 0.7, 0.18, 0.06, 0.03, 0.1, 0xffd9a0, 6); }
  return put([w, solidM], [g, glowM]);
}
/** One clump of greenery: arching blades with a few flowers. Low planting, never a potted tree. */
function clump(l: Weld, x: number, y: number, z: number, r: number, rnd: () => number, bloom: number | null) {
  const G = [0x2f6b34, 0x3f8a42, 0x5aa04a, 0x2a5a3c, 0x78b04c];
  const n = 9;
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.28 + rnd() * 0.6, h = r * (0.7 + rnd() * 0.6), lean = 0.35 + rnd() * 0.5;
    l.box(x + Math.cos(a) * r * 0.42, y + h * 0.45, z + Math.sin(a) * r * 0.42, r * 0.2, h, r * 0.1, G[Math.floor(rnd() * G.length)], -Math.cos(a) * lean, Math.sin(a) * lean); }
  l.box(x, y + r * 0.35, z, r * 0.7, r * 0.7, r * 0.7, G[Math.floor(rnd() * 2)], rnd());
  if (bloom !== null) for (let i = 0; i < 5; i++) { const a = rnd() * 6.28; l.box(x + Math.cos(a) * r * 0.5, y + r * (0.75 + rnd() * 0.4), z + Math.sin(a) * r * 0.5, 0.13, 0.13, 0.13, bloom, a, a); }
}
const BLOOMS = [0xe8587a, 0xf2c84a, 0xf4efe4, 0xe8743a, 0xa868c8];
/** A raised stone bed of low planting, w x d tiles, with an oak edge you could sit on. */
export function gardenBed(W: number, D: number, seed: number): THREE.Group {
  const s = new Weld(), l = new Weld(), rnd = seeded(seed + 5);
  s.box(0, 0.24, 0, W, 0.48, D, STONE); s.box(0, 0.03, 0, W + 0.12, 0.06, D + 0.12, STONE_D);
  for (const z of [-1, 1]) s.box(0, 0.51, z * (D / 2 - 0.13), W, 0.07, 0.3, OAK); for (const x of [-1, 1]) s.box(x * (W / 2 - 0.13), 0.51, 0, 0.3, 0.07, D, OAK);
  s.box(0, 0.5, 0, W - 0.5, 0.04, D - 0.5, 0x4a3628);
  const nx = Math.max(2, Math.round((W - 0.8) / 0.8)), nz = Math.max(1, Math.round((D - 0.7) / 0.8));
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const x = nx === 1 ? 0 : -W / 2 + 0.6 + (i / (nx - 1)) * (W - 1.2), z = nz === 1 ? 0 : -D / 2 + 0.6 + (j / (nz - 1)) * (D - 1.2);
    clump(l, x + (rnd() - 0.5) * 0.25, 0.52, z + (rnd() - 0.5) * 0.25, 0.4 + rnd() * 0.3, rnd, rnd() < 0.4 ? BLOOMS[Math.floor(rnd() * BLOOMS.length)] : null);
  }
  return put([s, solidM], [l, leafM]);
}
/** The lobby fountain: a round stone pool, a tiered bowl in the middle, water that catches the light. `water` turns slowly. */
export function fountainModel(R: number): THREE.Group {
  const s = new Weld(), l = new Weld(), rnd = seeded(41), N = 28;
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, x = Math.cos(a) * R, z = Math.sin(a) * R, len = (2 * Math.PI * R) / N + 0.06;
    const piece = new THREE.Matrix4().compose(new THREE.Vector3(x, 0.26, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -a, 0)), new THREE.Vector3(1, 1, 1));
    s.add(new THREE.BoxGeometry(0.42, 0.52, len), piece, i % 2 ? STONE : 0xada595);
    piece.setPosition(x, 0.55, z); s.add(new THREE.BoxGeometry(0.54, 0.08, len), piece, 0xb8b0a0); }
  s.can(0, 0.05, 0, R, R, 0.08, 0x2f5a62, 28);
  s.can(0, 0.5, 0, 0.42, 0.6, 0.9, STONE, 14); s.can(0, 1.0, 0, 1.25, 0.5, 0.26, 0xada595, 18); s.can(0, 1.15, 0, 1.28, 1.28, 0.05, BRASS, 18);
  s.can(0, 1.5, 0, 0.2, 0.28, 0.7, STONE, 12); s.can(0, 1.9, 0, 0.62, 0.22, 0.18, 0xada595, 14);
  for (let i = 0; i < 10; i++) { const a = i * 0.628 + 0.2; clump(l, Math.cos(a) * (R - 0.55), 0.3, Math.sin(a) * (R - 0.55), 0.3, rnd, i % 3 === 0 ? 0xf4b0c8 : null); }
  const g = put([s, solidM], [l, leafM]);
  const cv = document.createElement("canvas"); cv.width = cv.height = 256; const c = cv.getContext("2d");
  if (c) { c.fillStyle = "#2f727e"; c.fillRect(0, 0, 256, 256); c.lineCap = "round";
    for (let i = 0; i < 90; i++) { const r = 20 + rnd() * 106, a = rnd() * 6.28; c.strokeStyle = ["#6fc0c8", "#a8e0e0", "#2f7884", "#d8f4f0"][i % 4]; c.globalAlpha = 0.35 + rnd() * 0.4; c.lineWidth = 1.5 + rnd() * 3; c.beginPath(); c.arc(128, 128, r, a, a + 0.15 + rnd() * 0.5); c.stroke(); } }
  const waterM = new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(cv), roughness: 0.15, emissive: 0x2a6a74, emissiveIntensity: 0.12 });
  softLight(waterM, 0.5);
  const pool = new THREE.Mesh(new THREE.CircleGeometry(R - 0.12, 32), waterM); pool.rotation.x = -Math.PI / 2; pool.position.y = 0.36; g.add(pool);
  const bowl = new THREE.Mesh(new THREE.CircleGeometry(1.15, 24), waterM); bowl.rotation.x = -Math.PI / 2; bowl.position.y = 1.19; g.add(bowl);
  const fall = new THREE.MeshBasicMaterial({ color: 0xcdeef0, transparent: true, opacity: 0.4, depthWrite: false });
  const drops = new THREE.Group();
  for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, d = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.8, 0.12), fall); d.position.set(Math.cos(a) * 1.32, 0.78, Math.sin(a) * 1.32); d.rotation.y = -a; drops.add(d); }
  const jet = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.1, 0.7, 8), fall); jet.position.y = 2.3; g.add(drops, jet);
  g.userData.water = { pool, bowl, drops, jet };
  return g;
}
/** A stone column with a brass foot and collar, up to the ceiling. */
export function columnModel(H: number): THREE.Group {
  const w = new Weld();
  w.box(0, 0.14, 0, 1.0, 0.28, 1.0, 0x5a5048); w.can(0, 0.36, 0, 0.42, 0.46, 0.16, BRASS, 16);
  w.can(0, H / 2, 0, 0.36, 0.38, H - 0.6, 0xaaa294, 16);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; w.box(Math.cos(a) * 0.365, H / 2, Math.sin(a) * 0.365, 0.05, H - 1, 0.05, 0xa89e8e, 0, 0); }
  w.can(0, H - 0.42, 0, 0.46, 0.4, 0.14, BRASS, 16); w.box(0, H - 0.2, 0, 1.0, 0.34, 1.0, 0xaaa294);
  return put([w, solidM]);
}
/** BANCO OMBRA's cash machine: a navy cabinet with a gold header, a small cool screen, a keypad and a lit slot. */
export function atmModel(): THREE.Group {
  const w = new Weld(), g = new Weld(), N = 0x3a4a6c;
  w.box(0, 0.92, 0, 0.92, 1.84, 0.62, N); w.box(0, 0.06, 0.02, 0.98, 0.12, 0.7, 0x4c4c54); w.box(0, 1.88, 0, 0.98, 0.08, 0.68, BRASS);
  w.box(0, 0.98, 0.36, 0.78, 0.06, 0.26, STEEL, 0, 0.25); w.box(0, 1.34, 0.315, 0.66, 0.46, 0.03, INK); w.box(0, 0.62, 0.32, 0.6, 0.2, 0.03, STEEL);
  g.box(0, 1.35, 0.335, 0.54, 0.35, 0.01, 0x9fd4dc); g.box(-0.08, 1.42, 0.343, 0.3, 0.03, 0.005, 0x20506a); g.box(-0.12, 1.35, 0.343, 0.22, 0.03, 0.005, 0x20506a); g.box(0, 0.62, 0.34, 0.4, 0.04, 0.01, 0x8fe0a8);
  for (let i = 0; i < 9; i++) w.box(-0.12 + (i % 3) * 0.1, 1.03, 0.29 + Math.floor(i / 3) * 0.07, 0.07, 0.03, 0.05, CREAM, 0, 0.25);
  const out = put([w, solidM], [g, glowM]); const h = label("BANCO OMBRA", 0.86, 0.2, "#26365a", "#e8c878", "bold 58px Georgia, serif"); h.position.set(0, 1.7, 0.318); out.add(h); return out;
}
/** VEND KING: an oxblood cabinet with a cream crown board and a lit window of real rows of goods. */
export function vendingModel(seed: number): THREE.Group {
  const w = new Weld(), g = new Weld(), rnd = seeded(seed + 9), C = [0xd0453a, 0xe8b040, 0x3a7ab0, 0x4a9a62, 0xf0e4cc, 0xe07a3a];
  w.box(0, 1.05, 0, 1.12, 2.1, 0.74, 0x9a3038); w.box(0, 0.06, 0, 1.18, 0.12, 0.8, 0x4c4c54); w.box(0, 2.13, 0, 1.18, 0.07, 0.8, BRASS);
  g.box(-0.14, 1.2, 0.375, 0.74, 1.16, 0.01, 0xe6dcc4);
  for (let r = 0; r < 4; r++) { w.box(-0.14, 0.68 + r * 0.29, 0.42, 0.74, 0.025, 0.08, STEEL); for (let i = 0; i < 6; i++) w.box(-0.44 + i * 0.12, 0.79 + r * 0.29, 0.41, 0.085, 0.18, 0.06, C[Math.floor(rnd() * C.length)]); }
  w.box(0.4, 1.3, 0.385, 0.2, 0.7, 0.03, INK); g.box(0.4, 1.52, 0.405, 0.14, 0.08, 0.01, 0x9fe0b0); for (let i = 0; i < 6; i++) w.box(0.36 + (i % 2) * 0.08, 1.38 - Math.floor(i / 2) * 0.09, 0.405, 0.05, 0.05, 0.02, CREAM);
  w.box(-0.14, 0.34, 0.385, 0.62, 0.22, 0.03, INK);
  const out = put([w, solidM], [g, glowM]); const h = label("VEND KING", 1.02, 0.22, "#f0e2c2", "#8a2430", "bold 66px Georgia, serif"); h.position.set(0, 1.94, 0.38); out.add(h); return out;
}
/** A payphone on a steel post with side wings, a handset on its hook and a lit header. */
export function payphoneModel(): THREE.Group {
  const w = new Weld(), g = new Weld();
  w.box(0, 0.45, -0.05, 0.16, 0.9, 0.16, STEEL); w.box(0, 0.05, 0, 0.6, 0.1, 0.5, 0x4c4c54); w.box(0, 1.36, -0.12, 0.74, 1.05, 0.08, 0x3f5a78);
  for (const x of [-0.38, 0.38]) w.box(x, 1.36, 0.06, 0.05, 1.05, 0.42, 0x3f5a78);
  w.box(0.05, 1.32, 0.0, 0.42, 0.62, 0.2, INK); w.box(-0.24, 1.36, 0.08, 0.09, 0.34, 0.09, 0x5a5a62); w.box(-0.24, 1.55, 0.1, 0.13, 0.09, 0.12, 0x5a5a62); w.box(-0.24, 1.17, 0.1, 0.13, 0.09, 0.12, 0x5a5a62);
  for (let i = 0; i < 12; i++) w.box(-0.03 + (i % 3) * 0.08, 1.4 - Math.floor(i / 3) * 0.08, 0.11, 0.055, 0.055, 0.02, CREAM);
  w.box(0.05, 1.56, 0.11, 0.3, 0.05, 0.02, STEEL); g.box(0, 1.98, 0.02, 0.8, 0.2, 0.36, 0xf4e6c4);
  const out = put([w, solidM], [g, glowM]); const h = label("TELEPHONE", 0.78, 0.18, "#f4e6c4", "#2c4460", "bold 62px Georgia, serif"); h.position.set(0, 1.98, 0.205); out.add(h); return out;
}
/** The lantern either side of a shop door: a slim bronze post with a warm glass head. A vacant shop's is dark. */
export function doorLantern(lit: boolean): THREE.Group {
  const w = new Weld(), g = new Weld();
  w.box(0, 0.06, 0, 0.26, 0.12, 0.26, 0x6a5840); w.can(0, 0.95, 0, 0.035, 0.05, 1.7, 0x6a5840); w.box(0, 2.16, 0, 0.3, 0.05, 0.3, BRASS); w.box(0, 1.8, 0, 0.26, 0.05, 0.26, BRASS);
  (lit ? g : w).box(0, 1.98, 0, 0.18, 0.3, 0.18, lit ? 0xffe2ae : 0x6c675e);
  return put([w, solidM], [g, glowM]);
}
/** The tower directory: a brass-framed board on a stone foot, floors listed in rows. */
export function directoryModel(): THREE.Group {
  const w = new Weld(), g = new Weld();
  w.box(0, 0.16, 0, 1.3, 0.32, 0.5, STONE); w.box(0, 1.15, 0, 1.24, 1.7, 0.12, BRASS); w.box(0, 1.15, 0.04, 1.12, 1.58, 0.1, 0x2c4048);
  for (let i = 0; i < 9; i++) { g.box(-0.38, 1.62 - i * 0.13, 0.095, 0.16, 0.055, 0.01, 0xf0c878); g.box(0.1 - (i % 3) * 0.05, 1.62 - i * 0.13, 0.095, 0.62 - (i % 3) * 0.1, 0.045, 0.01, 0xd8e4dc); }
  const out = put([w, solidM], [g, glowM]); const h = label("SHADOW TOWER", 1.08, 0.17, "#2c4048", "#f0c878", "bold 56px Georgia, serif"); h.position.set(0, 1.8, 0.096); out.add(h); return out;
}
/** A hanging lamp: a small brass cap over a milk-glass globe, high enough to walk under. */
export function pendantModel(H: number): THREE.Group {
  const w = new Weld(), g = new Weld();
  w.box(0, H - 0.5, 0, 0.03, 1.0, 0.03, 0x6a5840); w.can(0, H - 1.0, 0, 0.08, 0.2, 0.14, BRASS, 12);
  const out = put([w, solidM], [g, glowM]);
  const globe = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 10), new THREE.MeshBasicMaterial({ color: 0xffe6b8 })); globe.position.y = H - 1.22; out.add(globe); return out;
}
/** An executive's oak desk: a leather writing top, a drawer pedestal either side, brass pulls, a banker's lamp. */
export function deskModel(): THREE.Group {
  const w = new Weld(), g = new Weld();
  w.box(0, 0.86, 0, 2.4, 0.08, 0.92, 0x8a6242); w.box(-0.05, 0.905, 0.02, 1.2, 0.012, 0.62, 0x3f5a4c); w.box(0, 0.5, -0.36, 1.2, 0.6, 0.05, OAK_D);
  for (const x of [-0.86, 0.86]) { w.box(x, 0.43, 0, 0.6, 0.78, 0.82, 0x7a5438); w.box(x, 0.04, 0, 0.64, 0.08, 0.86, OAK_D); for (const z of [-1, 1]) for (const y of [0.24, 0.47, 0.7]) { w.box(x, y, z * 0.415, 0.52, 0.19, 0.02, 0x93694a); w.box(x, y, z * 0.432, 0.14, 0.03, 0.02, BRASS); } }
  w.can(0.72, 0.92, 0.18, 0.09, 0.1, 0.03, BRASS); w.can(0.72, 1.05, 0.18, 0.015, 0.015, 0.26, BRASS); w.box(0.72, 1.2, 0.2, 0.34, 0.09, 0.15, 0x2f7a54); g.box(0.72, 1.15, 0.2, 0.3, 0.015, 0.12, 0xffe4a8);
  return put([w, solidM], [g, glowM]);
}
