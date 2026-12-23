import * as THREE from "three";
import { glowM, solidM, seeded, softLight, Weld } from "./goods";
/** Banco Ombra's vault (user, Dec 23): steel, brass, and what the bank is sitting on. */
const STEEL = 0x8f99a3, STEEL_D = 0x59626c, STEEL_L = 0xb4bdc6, BRASS = 0xc9a050, GOLD = 0xecd23a, GOLD_L = 0xffee86;
const steelM = new THREE.MeshStandardMaterial({ color: STEEL_L, roughness: 0.42, metalness: 0.15, emissive: 0x1c2228, emissiveIntensity: 1 });
const darkM = new THREE.MeshStandardMaterial({ color: STEEL_D, roughness: 0.5, metalness: 0.12, emissive: 0x12161a, emissiveIntensity: 1 });
const brassM = new THREE.MeshStandardMaterial({ color: BRASS, roughness: 0.35, metalness: 0.35, emissive: 0x3a2a08, emissiveIntensity: 0.4 });
for (const m of [steelM, darkM, brassM]) softLight(m, 0.9);
const weld = (w: Weld, g?: Weld) => { const o = new THREE.Group(); o.add(new THREE.Mesh(w.geo(), solidM)); if (g?.p.length) o.add(new THREE.Mesh(g.geo(), glowM)); return o; };

/**
 * The round door, three tiles wide, in a steel surround. It rolls along the wall like a coin when it opens; `vertical` is a
 * wall running north-south. Returns the part that rolls.
 */
export function vaultDoor(vertical: boolean): { group: THREE.Group; panel: THREE.Object3D } {
  const g = new THREE.Group(), R = 1.36, H = 3.1;
  const plate = new THREE.Shape(); plate.moveTo(-1.5, 0); plate.lineTo(1.5, 0); plate.lineTo(1.5, H); plate.lineTo(-1.5, H); plate.closePath();
  const hole = new THREE.Path(); hole.absarc(0, R + 0.06, R, 0, Math.PI * 2, true); plate.holes.push(hole);
  const surround = new THREE.Mesh(new THREE.ExtrudeGeometry(plate, { depth: 0.5, bevelEnabled: false, curveSegments: 40 }), darkM); surround.position.z = -0.25; g.add(surround);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(R, 0.07, 8, 48), brassM); lip.position.set(0, R + 0.06, 0.26); g.add(lip);
  const door = new THREE.Group(); door.position.set(0, R + 0.06, 0.42);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.05, R + 0.05, 0.3, 48), steelM); disc.rotation.x = Math.PI / 2; door.add(disc);
  for (const [r, z, m] of [[1.02, 0.18, darkM], [0.94, 0.22, steelM], [0.34, 0.27, darkM]] as const) { const c = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 0.08, 40), m); c.rotation.x = Math.PI / 2; c.position.z = z; door.add(c); }
  for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2, b = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.1, 8), brassM); b.rotation.x = Math.PI / 2; b.position.set(Math.cos(a) * 1.2, Math.sin(a) * 1.2, 0.18); door.add(b); }
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.05, 8, 32), brassM); wheel.position.z = 0.42; door.add(wheel);
  for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.62, 0.06), brassM), a = (i / 5) * Math.PI * 2; s.position.set(Math.cos(a) * 0.31, Math.sin(a) * 0.31, 0.42); s.rotation.z = a - Math.PI / 2; door.add(s); }
  g.add(door);
  // the wheel side looks out at the counter
  const holder = new THREE.Group(); g.rotation.y = vertical ? Math.PI / 2 : 0; holder.add(g);
  return { group: holder, panel: door };
}

/** A run of safe deposit boxes flat on a wall: rows of small steel doors, a brass number and a keyhole on each. */
export function boxWall(len: number, face: "n" | "s" | "e" | "w", seed: number): THREE.Group {
  const w = new Weld(), rnd = seeded(seed + 5);
  w.box(0, 1.35, 0.05, len, 2.7, 0.1, STEEL_D);
  w.box(0, 2.74, 0.14, len, 0.12, 0.3, BRASS); w.box(0, 0.08, 0.14, len, 0.16, 0.28, 0x3a4148);
  const rows: Array<[number, number, number]> = [[0.46, 0.5, 1], [0.94, 0.32, 2], [1.28, 0.22, 3], [1.52, 0.22, 3], [1.76, 0.22, 3], [2.0, 0.22, 3], [2.34, 0.36, 2]];
  for (let i = 0; i < len; i++) for (const [y, h, n] of rows) for (let k = 0; k < n; k++) {
    const x = -len / 2 + i + (k + 0.5) / n, bw = 1 / n - 0.04, open = rnd() < 0.012;
    w.box(x, y, open ? 0.2 : 0.12, bw, h, 0.06, [STEEL, STEEL, STEEL_L, 0x838d97][Math.floor(rnd() * 4)]);
    w.box(x, y + h * 0.22, open ? 0.24 : 0.16, bw * 0.34, 0.035, 0.02, BRASS);
    w.box(x, y - h * 0.18, open ? 0.24 : 0.16, 0.035, 0.05, 0.02, 0x20262c);
  }
  const body = weld(w), holder = new THREE.Group(); holder.add(body);
  body.rotation.y = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 }[face];
  const mid = (len - 1) / 2, off = 0.49;
  if (face === "s" || face === "n") body.position.set(mid, 0, face === "s" ? -off : off); else body.position.set(face === "e" ? -off : off, 0, mid);
  return holder;
}
/** Gold bars stacked crosswise on a steel skid. */
export function goldStack(seed: number): THREE.Group {
  const w = new Weld(), rnd = seeded(seed + 11);
  w.box(0, 0.1, 0, 1.3, 0.12, 1.1, STEEL_D); for (const x of [-0.5, 0.5]) w.box(x, 0.03, 0, 0.12, 0.06, 1.1, 0x30363c);
  const layers = 4 + Math.floor(rnd() * 4);
  for (let l = 0; l < layers; l++) for (let i = 0; i < 4 - (l > layers - 2 ? 1 : 0); i++) for (let j = 0; j < 2; j++) {
    const a = -0.42 + i * 0.28, b = -0.25 + j * 0.5, y = 0.22 + l * 0.13, c = rnd() < 0.3 ? GOLD_L : GOLD;
    if (l % 2) w.box(b * 1.1, y, a, 0.5, 0.11, 0.23, c); else w.box(a, y, b, 0.23, 0.11, 0.46, c);
  }
  return weld(w);
}
/** Banded notes in a wire cart. */
export function cashCart(seed: number): THREE.Group {
  const w = new Weld(), rnd = seeded(seed + 23);
  w.box(0, 0.24, 0, 1.2, 0.06, 0.9, STEEL_D); for (const x of [-0.55, 0.55]) for (const z of [-0.4, 0.4]) { w.box(x, 0.7, z, 0.05, 1.0, 0.05, STEEL_L); w.can(x, 0.1, z, 0.09, 0.09, 0.06, 0x20262c, 10, 0, Math.PI / 2); }
  for (const x of [-0.55, 0.55]) w.box(x, 1.18, 0, 0.04, 0.04, 0.84, STEEL_L);
  for (let l = 0; l < 4 + Math.floor(rnd() * 3); l++) for (const x of [-0.36, -0.12, 0.12, 0.36]) for (const z of [-0.2, 0.2]) { w.box(x, 0.34 + l * 0.12, z, 0.21, 0.1, 0.36, rnd() < 0.5 ? 0x7fa078 : 0x94b088); w.box(x, 0.34 + l * 0.12, z, 0.215, 0.104, 0.07, 0xe9dfca); }
  return weld(w);
}
/** The viewing table: green leather, a brass lamp, a long steel box pulled from the wall and opened. */
export function viewingTable(): THREE.Group {
  const w = new Weld(), g = new Weld();
  w.box(0, 0.78, 0, 1.5, 0.08, 0.9, 0x5e4230); w.box(0, 0.83, 0, 1.3, 0.02, 0.72, 0x2f5a44);
  for (const x of [-0.66, 0.66]) for (const z of [-0.36, 0.36]) w.box(x, 0.38, z, 0.09, 0.76, 0.09, 0x4a3222);
  w.box(0.1, 0.93, 0.05, 0.36, 0.16, 0.56, STEEL); w.box(0.1, 1.02, 0.05, 0.3, 0.02, 0.5, 0x20262c); w.box(0.1, 1.14, -0.24, 0.36, 0.28, 0.03, STEEL_L);
  w.box(0.04, 1.04, 0.1, 0.12, 0.06, 0.22, GOLD); w.box(0.18, 1.04, 0.0, 0.1, 0.05, 0.2, 0x94b088);
  w.can(-0.5, 0.86, -0.2, 0.12, 0.14, 0.05, BRASS, 14); w.can(-0.5, 1.04, -0.2, 0.02, 0.02, 0.34, BRASS); w.box(-0.5, 1.24, -0.14, 0.34, 0.1, 0.18, 0x2f7a54);
  g.box(-0.5, 1.185, -0.14, 0.28, 0.02, 0.12, 0xffe9b8);
  return weld(w, g);
}
/** A safe in one of three sizes: a counter-top box, or a tall banker's safe with a wheel. (The middle one is the old floor safe.) */
export function sizedSafe(big: boolean): THREE.Group {
  const w = new Weld();
  if (!big) {
    w.box(0, 0.3, 0, 0.62, 0.6, 0.56, 0x6d7780); w.box(0, 0.3, 0.29, 0.5, 0.48, 0.04, 0x9aa5ae); w.can(-0.08, 0.33, 0.33, 0.09, 0.09, 0.05, BRASS, 14, Math.PI / 2); w.box(0.14, 0.32, 0.33, 0.04, 0.16, 0.05, BRASS);
    return weld(w);
  }
  w.box(0, 0.06, 0, 1.24, 0.12, 1.02, 0x2a2f35); w.box(0, 1.08, 0, 1.18, 1.94, 0.94, 0x3f5148); w.box(0, 2.08, 0, 1.24, 0.08, 1.0, 0x2a3830);
  for (const x of [-0.27, 0.27]) { w.box(x, 1.08, 0.49, 0.5, 1.72, 0.06, 0x4d6358); w.box(x, 1.08, 0.525, 0.4, 1.56, 0.012, BRASS); w.box(x, 1.08, 0.532, 0.385, 1.54, 0.012, 0x4d6358); }
  for (const x of [-0.56, 0.56]) for (const y of [0.5, 1.08, 1.66]) w.can(x, y, 0.5, 0.045, 0.045, 0.2, BRASS, 8);
  w.can(-0.27, 1.32, 0.56, 0.12, 0.12, 0.05, 0xe9dfca, 18, Math.PI / 2); w.can(-0.27, 1.32, 0.6, 0.05, 0.05, 0.05, BRASS, 12, Math.PI / 2);
  const out = weld(w);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.025, 8, 24), brassM); wheel.position.set(0.05, 1.0, 0.62); out.add(wheel);
  for (let i = 0; i < 3; i++) { const s = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 0.03), brassM); s.position.set(0.05, 1.0, 0.62); s.rotation.z = (i / 3) * Math.PI; out.add(s); }
  return out;
}
