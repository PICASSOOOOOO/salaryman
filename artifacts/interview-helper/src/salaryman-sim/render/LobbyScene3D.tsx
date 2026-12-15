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
const CELL = 7; // css px per ASCII cell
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
  g.font = `bold ${Math.floor(size * 0.9)}px monospace`;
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
        col = c * 1.9 + 0.01;
      }
      vec2 f = fract(px / cell);
      float m = texture2D(tGlyph, vec2((gi + f.x) / nGlyph, f.y)).r;
      gl_FragColor = vec4(col * m, 1.0);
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

const LOOKS: Record<string, { suit: number; shirt: number; hair: number; skin: number; tie?: number; long?: boolean; cap?: number }> = {
  boy: { suit: 0x1c2230, shirt: 0xf2f2ea, hair: 0x15151a, skin: 0xd9a882, tie: 0xb0203a },
  girl: { suit: 0x2c1f33, shirt: 0xece6d6, hair: 0x3b2433, skin: 0xe2b394, long: true },
  receptionist: { suit: 0x1a5d63, shirt: 0xf0f0f0, hair: 0x2a1a12, skin: 0xdcae8c, long: true },
  security: { suit: 0x14213f, shirt: 0x2b3b66, hair: 0x101010, skin: 0xc79a76, cap: 0x0c1428 },
  visitor: { suit: 0x5a4a3a, shirt: 0xc9c2b0, hair: 0x2b2018, skin: 0xd5a585 },
};

function buildPerson(look: (typeof LOOKS)[string], visitorTint = 0): Rig {
  const g = new THREE.Group();
  const suitC = visitorTint ? new THREE.Color().setHSL(visitorTint, 0.45, 0.32).getHex() : look.suit;
  const suit = mat(suitC);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.24, 0.75, 10), suit);
  torso.position.y = 1.15;
  g.add(torso);
  const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.32, 0.05), mat(look.shirt));
  shirt.position.set(0, 1.32, 0.25);
  g.add(shirt);
  if (look.tie) {
    const tie = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.3, 0.05), mat(look.tie));
    tie.position.set(0, 1.25, 0.28);
    g.add(tie);
  }
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.2, 14, 12), mat(look.skin));
  head.position.y = 1.75;
  g.add(head);
  const hair = new THREE.Mesh(new THREE.SphereGeometry(0.215, 14, 10, 0, Math.PI * 2, 0, Math.PI / 1.9), mat(look.hair));
  hair.position.y = 1.78;
  g.add(hair);
  if (look.long) {
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.45, 0.12), mat(look.hair));
    back.position.set(0, 1.55, -0.16);
    g.add(back);
  }
  if (look.cap) {
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 12), mat(look.cap));
    cap.position.y = 1.93;
    g.add(cap);
  }
  const limb = (w: number, h: number, m: THREE.Material, x: number, y: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, 0);
    const l = new THREE.Mesh(new THREE.BoxGeometry(w, h, w), m);
    l.position.y = -h / 2;
    pivot.add(l);
    g.add(pivot);
    return pivot;
  };
  const legM = mat(0x16181f);
  const legL = limb(0.15, 0.78, legM, -0.11, 0.8);
  const legR = limb(0.15, 0.78, legM, 0.11, 0.8);
  const armL = limb(0.11, 0.62, suit, -0.36, 1.48);
  const armR = limb(0.11, 0.62, suit, 0.36, 1.48);
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.35, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6 }));
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  g.add(shadow);
  // people glow slightly from their own colours so they read as bright, dense glyphs against the floor
  g.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m && m.isMeshStandardMaterial) { m.emissive = m.color.clone().offsetHSL(0, 0.1, 0.22); m.emissiveIntensity = 0.55; }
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
    renderer.toneMappingExposure = 1.4;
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
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshStandardMaterial({ map: floorTex, color: 0xc4c4c4, roughness: 0.9, metalness: 0.05 }));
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

    scene.add(new THREE.AmbientLight(0x5a5f70, 1.3));
    scene.add(new THREE.HemisphereLight(0x8aa0cc, 0x101018, 0.6));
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
    const playerLight = pl(NEON.amber, 14, 0, 3, 0, 5.5); // small key light on the player, not a floodlight on the floor

    // Building lighting: warm-white ceiling fixtures on a grid so every part of
    // the lobby is lit like a real office, with the neon accents on top.
    const FIXTURE = 0xffe9c4;
    for (let fx = 8; fx < W; fx += 12) {
      for (let fz = 8; fz < H; fz += 12) {
        const l = new THREE.PointLight(FIXTURE, 18, 16, 1.2);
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
        r = buildPerson(LOOKS[role] ?? LOOKS.visitor, tint);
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
        r.phase += dt * 10;
      } else {
        r.phase *= 0.9;
      }
      const s = Math.sin(r.phase) * (dist > 0.01 ? 0.6 : 0);
      r.legL.rotation.x = s;
      r.legR.rotation.x = -s;
      r.armL.rotation.x = -s * 0.8;
      r.armR.rotation.x = s * 0.8;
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
      shader.uniforms.cell.value = (w < 600 ? CELL : CELL + 3) * pr;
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
      const dist = (13 * Math.pow(portrait, 0.85)) / Math.max(0.5, p.zoom);
      const back = dist * 0.62;
      camera.position.set(pp.x - Math.sin(yaw) * back, dist * 0.85, pp.z + Math.cos(yaw) * back);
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
