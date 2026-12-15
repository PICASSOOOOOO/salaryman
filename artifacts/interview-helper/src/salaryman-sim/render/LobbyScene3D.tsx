/**
 * SALARYMAN sim — 3D renderer with an ASCII post-process.
 *
 * Same props as LobbyCanvas, so the widget can switch renderers. The lobby is
 * built as a lit low-poly 3D scene (Zelda-style 3/4 camera), rendered to an
 * offscreen target, then redrawn as coloured ASCII: each screen cell picks a
 * glyph by brightness and keeps its own colour (solarpunk-cyberpunk palette).
 */
import { useEffect, useRef } from "react";
import * as THREE from "three";
import type { LobbyCanvasProps, LobbyCanvasObject, LobbyActorPosition } from "./LobbyCanvas";

const RAMP = " .:-=+*#%@";
const EDGES = "|/-\\"; // outline glyphs, picked by edge direction
const GLYPHS = RAMP + EDGES;
const CELL = 8; // css px per ASCII cell
const WALL_H = 3;

const NEON = { magenta: 0xff2fd0, cyan: 0x16e6ff, amber: 0xffb347, green: 0x52ff8a };

function glyphAtlas(): THREE.CanvasTexture {
  const size = 48;
  const c = document.createElement("canvas");
  c.width = size * GLYPHS.length;
  c.height = size;
  const g = c.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#fff";
  g.font = `900 ${Math.floor(size * 1.0)}px monospace`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (let i = 0; i < GLYPHS.length; i++) g.fillText(GLYPHS[i], i * size + size / 2, size / 2 + 2);
  const t = new THREE.CanvasTexture(c);
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  return t;
}

const asciiShader = {
  uniforms: {
    tScene: { value: null as THREE.Texture | null },
    tGlyph: { value: null as THREE.Texture | null },
    res: { value: new THREE.Vector2(1, 1) },
    cell: { value: CELL },
    tDepth: { value: null as THREE.Texture | null },
    nGlyph: { value: GLYPHS.length },
    nRamp: { value: RAMP.length },
    near: { value: 0.1 },
    far: { value: 200 },
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tScene; uniform sampler2D tGlyph; uniform sampler2D tDepth;
    uniform vec2 res; uniform float cell; uniform float nGlyph; uniform float nRamp; uniform float near; uniform float far;
    varying vec2 vUv;
    float ld(vec2 uv){ float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return (2.0 * near * far) / (far + near - z * (far - near)); }
    void main(){
      vec2 px = vUv * res;
      vec2 id = floor(px / cell);
      vec2 cuv = (id + 0.5) * cell / res;
      vec2 o = cell / res;
      vec3 c = texture2D(tScene, cuv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      // outlines: depth jumps between neighbouring cells become directional glyphs
      float d = ld(cuv);
      float gx = ld(cuv + vec2(o.x, 0.0)) - ld(cuv - vec2(o.x, 0.0));
      float gy = ld(cuv + vec2(0.0, o.y)) - ld(cuv - vec2(0.0, o.y));
      float edge = length(vec2(gx, gy)) / max(d, 0.001);
      float gi; vec3 col;
      if (edge > 0.09 && d < far * 0.9) {
        float a = mod(atan(gy, gx), 3.14159265);
        float k = a < 0.3927 || a > 2.7489 ? 0.0 : (a < 1.1781 ? 1.0 : (a < 1.9635 ? 2.0 : 3.0));
        gi = nRamp + k;
        col = max(c * 2.4, vec3(0.10, 0.85, 0.95) * 0.55);
      } else {
        // contrast curve: dark areas fall away to blank, lit subjects get dense glyphs
        float t = smoothstep(0.015, 0.6, l);
        gi = floor(clamp(t, 0.0, 0.999) * nRamp);
        col = c * 2.3 + 0.02;
      }
      vec2 f = fract(px / cell);
      float m = texture2D(tGlyph, vec2((gi + f.x) / nGlyph, f.y)).r;
      // a faint wash of each cell's own colour behind the glyph keeps lit rooms readable without losing the ASCII look
      vec3 wash = c * 0.22;
      gl_FragColor = vec4(mix(wash, col, m), 1.0);
    }`,
};

function mat(color: number, emissive = 0, ei = 1) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.1, emissive, emissiveIntensity: emissive ? ei : 0 });
}

function box(w: number, h: number, d: number, m: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.y = h / 2;
  return mesh;
}

/** One unique model per object kind, built from simple shapes. */
function buildProp(o: LobbyCanvasObject): THREE.Object3D {
  const k = o.spriteKey;
  const g = new THREE.Group();
  if (k.startsWith("reception")) {
    const desk = box(7, 1.1, 1.4, mat(0x2a2d3a));
    g.add(desk);
    const edge = box(7.05, 0.08, 0.08, mat(0x000000, NEON.cyan, 3));
    edge.position.set(0, 1.12, 0.72);
    g.add(edge);
    for (const x of [-2.4, -0.8, 0.8, 2.4]) {
      const mon = box(0.7, 0.45, 0.06, mat(0x111111, 0x2b6cff, 1.2));
      mon.position.set(x, 1.35, -0.2);
      g.add(mon);
    }
  } else if (k.startsWith("elevator") || k.startsWith("service-elevator")) {
    const svc = k.startsWith("service");
    g.add(box(1.7, 2.7, 0.3, mat(svc ? 0x3a3a3a : 0x4a5060)));
    const seam = box(0.05, 2.6, 0.32, mat(0x0a0a0a));
    g.add(seam);
    const ind = box(0.5, 0.18, 0.1, mat(0x000000, NEON.amber, 4));
    ind.position.set(0, 3.0, 0.1);
    g.add(ind);
  } else if (k.startsWith("stairwell")) {
    for (let i = 0; i < 5; i++) {
      const step = box(2, 0.25 + i * 0.3, 0.5, mat(0x3c3f4a));
      step.position.z = -i * 0.5 + 1;
      g.add(step);
    }
  } else if (k.startsWith("atm")) {
    g.add(box(0.9, 1.8, 0.7, mat(0x3a3e4c)));
    const scr = box(0.6, 0.4, 0.05, mat(0x000000, NEON.cyan, 2.5));
    scr.position.set(0, 1.35, 0.36);
    g.add(scr);
  } else if (k.startsWith("vending")) {
    g.add(box(1.1, 2.1, 0.8, mat(0x2a1830)));
    const glass = box(0.8, 1.4, 0.05, mat(0x000000, NEON.magenta, 2.2));
    glass.position.set(-0.05, 1.2, 0.41);
    g.add(glass);
  } else if (k.startsWith("payphone")) {
    g.add(box(0.7, 2.0, 0.35, mat(0x30343e)));
    const panel = box(0.4, 0.5, 0.05, mat(0x000000, NEON.amber, 1.5));
    panel.position.set(0, 1.3, 0.2);
    g.add(panel);
  } else if (k.startsWith("car")) {
    const body = box(3.6, 0.7, 1.7, mat(0x1d8a9c, 0x0a3a44, 0.4));
    body.position.y = 0.55;
    g.add(body);
    const cab = box(2.0, 0.6, 1.5, mat(0x0c1c24));
    cab.position.y = 1.2;
    g.add(cab);
    for (const [x, z] of [[-1.2, 0.85], [1.2, 0.85], [-1.2, -0.85], [1.2, -0.85]]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.33, 0.33, 0.25, 12), mat(0x050505));
      w.rotation.x = Math.PI / 2;
      w.position.set(x, 0.33, z);
      g.add(w);
    }
  } else if (k.startsWith("vehicle-kiosk")) {
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 2.6, 0.12, 32), mat(0x1a1d26, NEON.cyan, 0.25));
    plat.position.y = 0.06;
    g.add(plat);
  } else if (k.startsWith("plant")) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.35, 0.7, 10), mat(0x5a4636));
    pot.position.y = 0.35;
    g.add(pot);
    for (let i = 0; i < 7; i++) {
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35 + Math.random() * 0.25, 0), mat(0x2f9f4a, 0x0c3a18, 0.5));
      leaf.position.set((Math.random() - 0.5) * 0.9, 1.0 + Math.random() * 1.0, (Math.random() - 0.5) * 0.9);
      g.add(leaf);
    }
  } else if (k.startsWith("pillar")) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, WALL_H, 16), mat(0x3a3d48));
    p.position.y = WALL_H / 2;
    g.add(p);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.47, 0.04, 6, 20), mat(0x000000, NEON.magenta, 2));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 2.2;
    g.add(ring);
  } else if (k.startsWith("bench") || k.startsWith("chair")) {
    const bench = k.startsWith("bench");
    g.add(box(bench ? 3 : 0.9, 0.45, 0.8, mat(0x6a2f86)));
    const back = box(bench ? 3 : 0.9, 0.6, 0.15, mat(0x8a3aa8));
    back.position.set(0, 0.6, -0.35);
    g.add(back);
  } else if (k.startsWith("glass")) {
    const m = new THREE.MeshStandardMaterial({ color: 0x66ccff, emissive: NEON.cyan, emissiveIntensity: 0.25, transparent: true, opacity: 0.35 });
    g.add(box(1.0, 2.6, 0.08, m));
  } else {
    g.add(box(0.8, 0.8, 0.8, mat(0x444444)));
  }
  g.position.set(o.x + 0.5, 0, o.y + 0.5);
  g.userData.spriteKey = k;
  return g;
}

type Rig = { group: THREE.Group; legL: THREE.Object3D; legR: THREE.Object3D; armL: THREE.Object3D; armR: THREE.Object3D; target: THREE.Vector3; phase: number };

type Hair = "slick" | "bob" | "long" | "crop";
type Look = { suit: number; shirt: number; hair: number; skin: number; tie?: number; stripe?: number; hairStyle: Hair; cap?: number; skirt?: boolean; briefcase?: boolean; umbrella?: boolean; pocket?: number; wide?: number };

// 1983 Tokyo office swag: big boxy double-breasted suits in olive, tan and gray, pale shirts, striped ties with a pin
const LOOKS: Record<string, Look> = {
  boy: { suit: 0x5f675c, shirt: 0xcfd8b4, hair: 0x16161c, skin: 0xd9a882, tie: 0x4a2f6a, stripe: 0xc9a84a, hairStyle: "slick", umbrella: true, pocket: 0xff2f8a },
  girl: { suit: 0x6a4a60, shirt: 0xf2ecdc, hair: 0x1c1418, skin: 0xe2b394, hairStyle: "bob", skirt: true, briefcase: true, pocket: 0x59e6ff, wide: 1.1 },
  receptionist: { suit: 0x1a5d63, shirt: 0xf0f0f0, hair: 0x2a1a12, skin: 0xdcae8c, tie: 0xff7a59, hairStyle: "bob", skirt: true },
  security: { suit: 0x1c2a4f, shirt: 0x3b4b78, hair: 0x101010, skin: 0xc79a76, hairStyle: "crop", cap: 0x0c1428 },
  visitor: { suit: 0x6e6858, shirt: 0xc9d2b8, hair: 0x2b2018, skin: 0xd5a585, tie: 0x6a3a3a, stripe: 0xd8d0a0, hairStyle: "slick" },
};
const VISITOR_HAIR: Hair[] = ["slick", "crop", "bob", "slick", "long"];

function part(geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

/** A natural low-poly office worker: padded boxy shoulders, double-breasted jacket, lapels, striped tie, loose trousers, a real face. */
function buildPerson(look: Look, visitorTint = 0, variant = 0): Rig {
  const g = new THREE.Group();
  const suitC = visitorTint ? new THREE.Color().setHSL(visitorTint, 0.3, 0.34).getHex() : look.suit;
  const hairStyle = visitorTint ? VISITOR_HAIR[variant % VISITOR_HAIR.length] : look.hairStyle;
  const suit = mat(suitC);
  const lapel = mat(new THREE.Color(suitC).multiplyScalar(1.3).getHex());
  const skin = mat(look.skin);
  const hairM = mat(look.hair);
  const dark = mat(0x0c0d12);
  const gold = mat(0xe0b84a);
  const w = look.wide ?? 1;

  // jacket: long, boxy, oversized with padded shoulders
  const jacket = part(new THREE.CylinderGeometry(0.31 * w, 0.3 * w, 0.7, 10), suit, 0, 1.25, 0, g);
  jacket.scale.z = 0.62;
  part(new THREE.BoxGeometry(0.82 * w, 0.14, 0.32), suit, 0, 1.58, 0, g);
  // shirt V, collar, striped tie with a pin
  const v = part(new THREE.CylinderGeometry(0.085, 0.0, 0.34, 3), mat(look.shirt), 0, 1.44, 0.17, g);
  v.rotation.y = Math.PI;
  for (const sx of [-1, 1]) {
    part(new THREE.BoxGeometry(0.07, 0.07, 0.07), mat(look.shirt), sx * 0.06, 1.62, 0.1, g);
    const l = part(new THREE.BoxGeometry(0.1, 0.42, 0.03), lapel, sx * 0.13, 1.4, 0.185, g);
    l.rotation.z = sx * -0.22;
    for (const by of [1.24, 1.08]) part(new THREE.CylinderGeometry(0.022, 0.022, 0.02, 8), gold, sx * 0.1, by, 0.195, g).rotation.x = Math.PI / 2;
  }
  if (look.tie) {
    part(new THREE.BoxGeometry(0.06, 0.36, 0.025), mat(look.tie), 0, 1.4, 0.2, g);
    if (look.stripe) for (const sy of [1.52, 1.44, 1.36, 1.28]) part(new THREE.BoxGeometry(0.062, 0.022, 0.028), mat(look.stripe), 0, sy, 0.203, g).rotation.z = 0.5;
    if (look.stripe) part(new THREE.BoxGeometry(0.075, 0.014, 0.03), gold, 0, 1.44, 0.215, g);
  }
  if (look.pocket) part(new THREE.BoxGeometry(0.07, 0.045, 0.02), mat(look.pocket), 0.2, 1.5, 0.185, g);

  // neck and head, a touch smaller so proportions read as an adult
  part(new THREE.CylinderGeometry(0.06, 0.07, 0.12, 8), skin, 0, 1.68, 0, g);
  const head = part(new THREE.SphereGeometry(0.15, 18, 14), skin, 0, 1.84, 0, g);
  head.scale.set(0.95, 1.18, 1);
  // face: eyes, brows, nose, mouth, so it catches the light
  for (const sx of [-1, 1]) {
    part(new THREE.BoxGeometry(0.036, 0.026, 0.02), dark, sx * 0.055, 1.855, 0.138, g);
    part(new THREE.BoxGeometry(0.06, 0.013, 0.02), hairM, sx * 0.055, 1.895, 0.14, g).rotation.z = sx * 0.12;
    part(new THREE.BoxGeometry(0.03, 0.09, 0.06), skin, sx * 0.152, 1.84, 0, g); // ears
  }
  part(new THREE.BoxGeometry(0.026, 0.05, 0.035), new THREE.MeshStandardMaterial({ color: new THREE.Color(look.skin).multiplyScalar(0.85) }), 0, 1.82, 0.148, g);
  part(new THREE.BoxGeometry(0.05, 0.011, 0.02), mat(0x7a2a2a), 0, 1.775, 0.138, g);
  // hair
  part(new THREE.SphereGeometry(0.162, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.15), hairM, 0, 1.865, -0.012, g);
  if (hairStyle === "slick") {
    part(new THREE.SphereGeometry(0.13, 12, 8), hairM, 0, 1.86, -0.075, g); // swept-back volume
    part(new THREE.BoxGeometry(0.2, 0.05, 0.1), hairM, -0.04, 1.985, 0.09, g).rotation.z = 0.22; // side part
    for (const sx of [-1, 1]) part(new THREE.BoxGeometry(0.03, 0.1, 0.07), hairM, sx * 0.14, 1.83, 0.02, g); // sideburns
  } else if (hairStyle === "bob") {
    part(new THREE.BoxGeometry(0.35, 0.26, 0.3), hairM, 0, 1.8, -0.045, g);
    part(new THREE.BoxGeometry(0.31, 0.05, 0.05), hairM, 0, 1.955, 0.125, g);
  } else if (hairStyle === "long") {
    part(new THREE.BoxGeometry(0.33, 0.55, 0.1), hairM, 0, 1.62, -0.15, g);
  }
  if (look.cap) {
    part(new THREE.CylinderGeometry(0.17, 0.18, 0.09, 12), mat(look.cap), 0, 1.98, 0, g);
    part(new THREE.BoxGeometry(0.2, 0.02, 0.1), mat(look.cap), 0, 1.945, 0.17, g);
  }

  const limb = (parts: Array<[THREE.BufferGeometry, THREE.Material, number]>, x: number, y: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    for (const [geo, m, py] of parts) part(geo, m, 0, py, 0, pivot);
    g.add(pivot);
    return pivot;
  };
  // legs: loose pleated trousers (or skirt + dark tights) and shoes, pivoting at the hip
  const legM = look.skirt ? dark : mat(new THREE.Color(suitC).multiplyScalar(1.0).getHex());
  const leg = look.skirt ? new THREE.CylinderGeometry(0.075, 0.06, 0.84, 8) : new THREE.CylinderGeometry(0.15, 0.115, 0.86, 8);
  const shoe = new THREE.BoxGeometry(0.13, 0.08, 0.27);
  const legL = limb([[leg, legM, -0.44], [shoe, dark, -0.9]], -0.12, 0.95);
  const legR = limb([[leg, legM, -0.44], [shoe, dark, -0.9]], 0.12, 0.95);
  legL.children[1].position.z = 0.05;
  legR.children[1].position.z = 0.05;
  if (look.skirt) part(new THREE.CylinderGeometry(0.24, 0.29, 0.36, 10), suit, 0, 0.8, 0, g).scale.z = 0.78;
  // arms: wide sleeves with hands, pivoting at the padded shoulder
  const sleeve = new THREE.CylinderGeometry(0.085, 0.07, 0.62, 8);
  const hand = new THREE.SphereGeometry(0.058, 8, 6);
  const armL = limb([[sleeve, suit, -0.3], [hand, skin, -0.66]], -0.44 * w, 1.56);
  const armR = limb([[sleeve, suit, -0.3], [hand, skin, -0.66]], 0.44 * w, 1.56);
  armL.userData.rest = { x: -0.12, z: -0.07 };
  armR.userData.rest = { x: -0.12, z: 0.07 };
  if (look.briefcase) {
    const bag = new THREE.Group();
    part(new THREE.BoxGeometry(0.08, 0.28, 0.38), mat(0x5a3418), 0, -0.84, 0, bag);
    part(new THREE.BoxGeometry(0.03, 0.05, 0.12), mat(0xffb347), 0, -0.68, 0, bag);
    armR.add(bag);
  }
  if (look.umbrella) {
    // rolled umbrella carried tipped back over the shoulder
    const um = new THREE.Group();
    um.position.set(0, -0.66, 0);
    um.rotation.x = -0.75;
    part(new THREE.CylinderGeometry(0.016, 0.016, 1.0, 6), mat(0x23294a), 0, 0.42, 0, um);
    part(new THREE.CylinderGeometry(0.03, 0.016, 0.5, 8), mat(0x23294a), 0, 0.6, 0, um);
    part(new THREE.BoxGeometry(0.035, 0.035, 0.14), mat(0x6a3f1e), 0, -0.1, 0.05, um);
    armR.add(um);
  }
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.4, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  g.add(shadow);
  g.rotation.order = "YXZ";
  g.scale.setScalar(1.1);
  g.userData.carry = look.umbrella || look.briefcase ? 0.25 : 1;
  // people glow slightly from their own colours so they read as bright, dense glyphs against the floor
  g.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m && m.isMeshStandardMaterial) { m.emissive = m.color.clone().offsetHSL(0, -0.05, 0.1); m.emissiveIntensity = 0.5; }
  });
  return { group: g, legL, legR, armL, armR, target: new THREE.Vector3(), phase: 0 };
}

export function LobbyScene3D(props: LobbyCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.9;
    host.appendChild(renderer.domElement);
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
    const target = new THREE.WebGLRenderTarget(2, 2);
    target.depthTexture = new THREE.DepthTexture(2, 2);

    const post = new THREE.Scene();
    const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const shader = new THREE.ShaderMaterial({ ...asciiShader, uniforms: THREE.UniformsUtils.clone(asciiShader.uniforms) });
    shader.uniforms.tGlyph.value = glyphAtlas();
    shader.uniforms.tScene.value = target.texture;
    shader.uniforms.tDepth.value = target.depthTexture;
    post.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shader));

    // ---- static world ----
    const { floorWidth: W, floorHeight: H, floorRows } = propsRef.current;
    const floorTex = (() => {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 512;
      const g = c.getContext("2d")!;
      g.fillStyle = "#1a1e27";
      g.fillRect(0, 0, 512, 512);
      g.strokeStyle = "#2c3442";
      g.lineWidth = 3;
      for (let i = 0; i <= 512; i += 64) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke();
        g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke();
      }
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(W / 4, H / 4);
      return t;
    })();
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: floorTex, color: 0xa8a8a8, roughness: 0.9, metalness: 0.05 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(W / 2, 0, H / 2);
    scene.add(floor);

    const wallM = mat(0x3c4150);
    floorRows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] !== "#") continue;
        const south = y === H - 1;
        const h = south ? 0.4 : WALL_H;
        const w = box(1, h, 1, wallM);
        w.position.set(x + 0.5, h / 2, y + 0.5);
        scene.add(w);
      }
    });
    // greenery along the north wall (solarpunk) and a neon sign over the lifts
    for (let x = 2; x < W - 2; x += 2) {
      const vine = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4 + Math.random() * 0.3, 0), mat(0x2c8f45, 0x0b3a18, 0.6));
      vine.position.set(x + Math.random(), 2.2 + Math.random() * 0.8, 1.15);
      scene.add(vine);
    }
    const sign = box(8, 0.5, 0.1, mat(0x000000, NEON.magenta, 4));
    sign.position.set(W / 2, 3.4, 1.1);
    scene.add(sign);

    scene.add(new THREE.AmbientLight(0x6a7088, 2.4));
    scene.add(new THREE.HemisphereLight(0x9ab0dd, 0x1a1a24, 1.4));
    const pl = (c: number, i: number, x: number, y: number, z: number, d = 14) => {
      const l = new THREE.PointLight(c, i * 3, d * 1.3, 1.4);
      l.position.set(x, y, z);
      scene.add(l);
      return l;
    };
    pl(NEON.magenta, 40, W / 2, 3, 3);
    pl(NEON.cyan, 30, 20.5, 2.5, 9.5);
    pl(NEON.green, 18, 4, 2.5, 4);
    pl(NEON.green, 18, W - 4, 2.5, 4);
    pl(0x88aaff, 16, 8, 3, 17);
    pl(0x88aaff, 16, W - 8, 3, 17);
    const playerLight = pl(0xffe6c4, 5, 0, 3, 0, 2.6); // small key light on the player, not a floodlight on the floor

    // Building lighting: warm-white ceiling fixtures on a grid so every part of
    // the lobby is lit like a real office, with the neon accents on top.
    const FIXTURE = 0xffe9c4;
    for (let fx = 8; fx < W; fx += 12) {
      for (let fz = 8; fz < H; fz += 12) {
        const l = new THREE.PointLight(FIXTURE, 30, 20, 1.1);
        l.position.set(fx, 2.8, fz);
        scene.add(l);
      }
    }

    // ---- props ----
    const propMeshes = new Map<string, THREE.Object3D>();
    const syncProps = (list: LobbyCanvasObject[]) => {
      for (const o of list) {
        const key = o.id ?? `${o.spriteKey}@${o.x},${o.y}`;
        const existing = propMeshes.get(key);
        if (existing && existing.userData.spriteKey === o.spriteKey) continue;
        if (existing) scene.remove(existing);
        const m = buildProp(o);
        if (o.spriteKey.includes("-open")) m.position.x += 0.8;
        propMeshes.set(key, m);
        scene.add(m);
      }
    };

    // ---- actors ----
    const rigs = new Map<string, Rig>();
    const rigFor = (a: LobbyActorPosition & { identity?: string }, isPlayer: boolean) => {
      const id = isPlayer ? "__player" : a.id ?? `${a.kind}`;
      let r = rigs.get(id);
      if (!r) {
        const role = isPlayer ? (a.identity === "girl" ? "girl" : "boy") : a.kind ?? "visitor";
        const tint = role === "visitor" ? ((rigs.size * 0.17) % 1) : 0;
        r = buildPerson(LOOKS[role] ?? LOOKS.visitor, tint, rigs.size);
        r.group.position.set(a.x + 0.5, 0, a.y + 0.5);
        rigs.set(id, r);
        scene.add(r.group);
      }
      r.target.set(a.x + 0.5, 0, a.y + 0.5);
      return r;
    };

    const animate = (r: Rig, dt: number) => {
      const p = r.group.position;
      const d = r.target.clone().sub(p);
      const dist = d.length();
      if (dist > 0.01) {
        const step = Math.min(dist, dt * 4.5);
        p.add(d.multiplyScalar(step / dist));
        r.group.rotation.y = Math.atan2(r.target.x - p.x || d.x, r.target.z - p.z || d.z);
        r.phase += dt * 8;
      } else {
        r.phase *= 0.9;
      }
      // relaxed, natural gait: shorter swing, a little hip bob and forward lean, carried items stay still
      const moving = dist > 0.01;
      const s = Math.sin(r.phase) * (moving ? 0.45 : 0);
      const carry = (r.group.userData.carry as number) ?? 1;
      r.legL.rotation.x = s;
      r.legR.rotation.x = -s;
      r.armL.rotation.x = -s * 0.7 + r.armL.userData.rest.x;
      r.armR.rotation.x = s * 0.7 * carry + r.armR.userData.rest.x;
      r.armL.rotation.z = r.armL.userData.rest.z;
      r.armR.rotation.z = r.armR.userData.rest.z;
      p.y = moving ? Math.abs(Math.sin(r.phase)) * 0.035 : 0;
      r.group.rotation.x = moving ? 0.05 : 0;
    };

    // ---- input ----
    const ray = new THREE.Raycaster();
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const pointers = new Map<number, { x: number; y: number }>();
    let pinch = 0;
    const onDown = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size !== 1) return;
      const r = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = new THREE.Vector3();
      if (ray.ray.intersectPlane(ground, hit)) propsRef.current.onTapToWalk({ x: Math.floor(hit.x), y: Math.floor(hit.z) });
    };
    const onMove = (e: PointerEvent) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()];
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (pinch) propsRef.current.onZoomChange(Math.min(3, Math.max(0.5, propsRef.current.zoom * (d / pinch))));
        pinch = d;
      }
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (pointers.size < 2) pinch = 0;
    };
    // Mouse wheel is reserved for the floor map; the camera zooms by pinch only.
    const onWheel = (e: WheelEvent) => e.preventDefault();
    const el = renderer.domElement;
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);
    el.addEventListener("wheel", onWheel, { passive: false });

    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = `${w}px`;
      renderer.domElement.style.height = `${h}px`;
      const pr = renderer.getPixelRatio();
      target.setSize(Math.floor(w * pr), Math.floor(h * pr));
      shader.uniforms.res.value.set(w * pr, h * pr);
      shader.uniforms.cell.value = (w < 600 ? CELL - 1 : CELL) * pr;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    let raf = 0;
    let last = performance.now();
    let yaw = (propsRef.current.viewQuarter ?? 0) * (Math.PI / 2);
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const p = propsRef.current;
      syncProps([...(p.fixtures ?? []), ...(p.props ?? [])]);
      const seen = new Set<string>(["__player"]);
      animate(rigFor(p.player, true), dt);
      for (const n of p.npcs ?? []) {
        const r = rigFor(n, false);
        seen.add(n.id ?? `${n.kind}`);
        animate(r, dt);
      }
      for (const [id, r] of rigs) if (!seen.has(id)) { scene.remove(r.group); rigs.delete(id); }
      const pp = rigs.get("__player")!.group.position;
      playerLight.position.set(pp.x - Math.sin(yaw) * 1.1, 1.5, pp.z + Math.cos(yaw) * 1.1);
      // ease toward the requested quarter turn (Q/E, LB/RB, touch turn buttons)
      const targetYaw = (p.viewQuarter ?? 0) * (Math.PI / 2);
      yaw += (targetYaw - yaw) * Math.min(1, dt * 10);
      // portrait phones get a farther camera so the room around the player stays readable
      const portrait = Math.max(1, host.clientHeight / Math.max(1, host.clientWidth));
      const dist = (10.5 * Math.pow(portrait, 0.85)) / Math.max(0.5, p.zoom);
      const back = dist * 0.78; // lower 3/4 angle so faces show, not just the tops of heads
      camera.position.set(pp.x - Math.sin(yaw) * back, dist * 0.7, pp.z + Math.cos(yaw) * back);
      camera.lookAt(pp.x, 0.6, pp.z);
      renderer.setRenderTarget(target);
      renderer.render(scene, camera);
      renderer.setRenderTarget(null);
      renderer.render(post, postCam);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      el.removeEventListener("wheel", onWheel);
      target.dispose();
      renderer.dispose();
      host.removeChild(el);
    };
  }, []);

  return <div ref={hostRef} className={props.className} aria-label={props.ariaLabel} role="img" style={{ background: "#000" }} />;
}
