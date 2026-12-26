import { boxWall, cashCart, goldStack, sizedSafe, vaultDoor, viewingTable } from "./vault";
import { NORMAL_CEILING } from "../data/floor-styles";
import { armchairModel, atmModel, benchModel, columnModel, deskModel, directoryModel, doorLantern, fountainModel, gardenBed, leafM as bedLeafM, lowTableModel, payphoneModel, pendantModel, sofaModel, vendingModel } from "./fixtures";
import { counterTile, diningTable, goodsTable, goodsWall, softLight } from "./goods";
import type { GoodsKind } from "../data/shop-goods";
import { cameraDrift } from "../data/camera-drift";
import { speechFor } from "../data/speech";
import { brandOf } from "../data/brands";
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
import { paintFloor } from "../data/floor-styles";
import { dress, type Look } from "../data/wardrobe";
import { storeLogoImage } from "../data/store-logo";
import { brandEmblemImage, paintBrandMark } from "../data/brand-marks";
import { QUALITY, getLook, getPaintMix, getQuality, perf } from "../settings";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { clone as cloneSkinned } from "three/addons/utils/SkeletonUtils.js";
import { PLATE, glassFrontAt } from "../data/tower-floors";
import { roomAt, plateRooms } from "../data/rooms";
import { toruDance } from "../data/toru";
import { carAt as sweepAt } from "../data/transit";
import { hasLive, liveCar, liveNow } from "../data/elevators";
import type { CarId } from "../data/transit";
import { parsePetKind } from "../data/pets";
import type { LobbyCanvasProps, LobbyCanvasObject, LobbyActorPosition } from "./LobbyCanvas";
import { aim, asleep, measure } from "./sleep";

const RAMP = " .,:;-~+=i!1tfLCO08#%&@"; // letters and symbols by brightness, like the ASCII MMORPG reference
const EDGES = "|/-\\"; // outline glyphs, picked by edge direction
// surface letters (AUTOPILOT 2, the world as true ASCII): walls are built of blocky letters, leaves of sprigs
const EXTRA = "HMW*&n_^\"'()<>[]"; // + shaped letters: CLEAN picks one whose shape matches the cell (Dec 20)
const GLYPHS = RAMP + EDGES + EXTRA;
const gIx = (ch: string) => GLYPHS.indexOf(ch).toFixed(1);
export const HIFI_CELL = 0.72; // CLEAN (high fidelity) draws finer letters: 5 px cells instead of 7
export const CELL = 7; // css px per ASCII cell: big enough that every cell reads as a letter (4 px read as a dot screen, user Dec 17)
// a deeper ceiling (user, Dec 16): room for proper store signs over the doors
let WALL_H = 4; // set per floor when the scene mounts (lobby and Mezzanine are high, see floor-styles)

const NEON = { magenta: 0xff2fd0, cyan: 0x16e6ff, amber: 0xffb347, green: 0x52ff8a };

export const GLYPH_SHAPE = Array.from({ length: GLYPHS.length }, () => new THREE.Vector4());
export function glyphAtlas(): THREE.CanvasTexture {
  const size = 64; // a sharper letter atlas for the finer, high-fidelity cells
  const c = document.createElement("canvas");
  c.width = size * GLYPHS.length;
  c.height = size;
  const g = c.getContext("2d")!;
  g.fillStyle = "#000";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#fff";
  g.font = `800 ${Math.floor(size * 0.95)}px Menlo, Consolas, "DejaVu Sans Mono", "Liberation Mono", monospace`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  for (let i = 0; i < GLYPHS.length; i++) g.fillText(GLYPHS[i], i * size + size / 2, size / 2 + 2);
  // shape vectors (CLEAN, Dec 20): how much of each quarter of the cell every letter covers, so the shader can pick
  // the letter whose shape matches the light under it (a bright top half gets ^ or ", a bright left edge gets [ or ( )
  const px = g.getImageData(0, 0, c.width, size).data;
  let peak = 0;
  for (let i = 0; i < GLYPHS.length; i++) {
    const q = [0, 0, 0, 0];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) q[(y < size / 2 ? 0 : 2) + (x < size / 2 ? 0 : 1)] += px[(y * c.width + i * size + x) * 4] / 255;
    const n = (size * size) / 4;
    GLYPH_SHAPE[i].set(q[0] / n, q[1] / n, q[2] / n, q[3] / n);
    peak = Math.max(peak, (q[0] + q[1] + q[2] + q[3]) / (4 * n));
  }
  for (const v of GLYPH_SHAPE) v.multiplyScalar(1 / Math.max(peak, 0.01));
  const t = new THREE.CanvasTexture(c);
  t.minFilter = THREE.LinearFilter;
  t.magFilter = THREE.LinearFilter;
  return t;
}

/** The floor writes alpha 0.5 into the scene target so the ASCII pass can tell floor from things standing on it. */
export function markFloor(m: THREE.Material): void {
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <dithering_fragment>", "#include <dithering_fragment>\n  gl_FragColor.a = 0.5;"); };
}

/** Tag a material's alpha in the scene target so the ASCII pass can pick letters for that kind of surface
 *  (walls 0.96, leaves 0.12; the floor is 0.5 and people 0.85). Chains any shader hook already on the material. */
export function markAlpha(m: THREE.Material, a: number): void {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => { prev?.call(m, sh, r); sh.fragmentShader = sh.fragmentShader.replace("#include <dithering_fragment>", `#include <dithering_fragment>\n  gl_FragColor.a = ${a.toFixed(2)};`); };
  m.needsUpdate = true;
}

markAlpha(bedLeafM, 0.12);

/** A soft shaft of light from a lamp down to the floor (user, Dec 21, the pixel-art clip: light beams). Additive, never
 *  touches the scene alpha the ASCII pass reads; one shared material whose strength follows the night. */
export const BEAM_MAT = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
BEAM_MAT.blending = THREE.CustomBlending;
BEAM_MAT.blendSrc = THREE.SrcAlphaFactor; BEAM_MAT.blendDst = THREE.OneFactor;
BEAM_MAT.blendSrcAlpha = THREE.ZeroFactor; BEAM_MAT.blendDstAlpha = THREE.OneFactor;
let beamTex: THREE.Texture | null = null;
function lightBeam(top: number, r: number): THREE.Mesh {
  if (!beamTex && typeof document !== "undefined") {
    const c = document.createElement("canvas"); c.width = 4; c.height = 64;
    const x = c.getContext("2d");
    if (x) { const gr = x.createLinearGradient(0, 0, 0, 64); gr.addColorStop(0, "rgba(255,255,255,1)"); gr.addColorStop(0.5, "rgba(255,255,255,0.35)"); gr.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = gr; x.fillRect(0, 0, 4, 64); }
    beamTex = new THREE.CanvasTexture(c); BEAM_MAT.alphaMap = beamTex; BEAM_MAT.needsUpdate = true;
  }
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.12, r, top, 16, 1, true), BEAM_MAT);
  m.position.y = top / 2; m.renderOrder = 2; m.castShadow = false; m.receiveShadow = false;
  return m;
}

/** People write alpha 0.85 so the ASCII pass can give them richer letters than the furniture around them. */
export function markPerson(root: THREE.Object3D): void {
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | THREE.Material[] | undefined;
    for (const mm of m ? (Array.isArray(m) ? m : [m]) : []) {
      if (mm.userData.personMarked) continue;
      if ((mm as THREE.Material & { transparent?: boolean }).transparent) continue;
      mm.userData.personMarked = true;
      mm.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <dithering_fragment>", "#include <dithering_fragment>\n  gl_FragColor.a = 0.85;"); };
      mm.needsUpdate = true;
    }
  });
}

export const asciiShader = {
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
    paint: { value: 0.3 },
    bgBlank: { value: 0 },
    time: { value: 0 },
    warmth: { value: 1 }, // 1 = lamp-lit amber, 0 = daylight or neutral office light
    gShape: { value: GLYPH_SHAPE },
    clean: { value: 1 }, // CLEAN look (user, Dec 20: "I want our game to be clean")
    detail: { value: 1 }, // 1 HIGH, 0.6 MEDIUM, 0 LOW: how much of the extra shading runs
  },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tScene; uniform sampler2D tGlyph; uniform sampler2D tDepth;
    uniform vec2 res; uniform float cell; uniform float nGlyph; uniform float nRamp; uniform float near; uniform float far; uniform float paint; uniform float bgBlank; uniform float time; uniform float detail; uniform float warmth; uniform float clean; uniform vec4 gShape[${GLYPHS.length}];
    varying vec2 vUv;
    float hsh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float vnoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hsh(i), hsh(i + vec2(1.0, 0.0)), f.x), mix(hsh(i + vec2(0.0, 1.0)), hsh(i + vec2(1.0, 1.0)), f.x), f.y); }
    float fbm(vec2 p){ return vnoise(p) * 0.55 + vnoise(p * 2.03 + 1.7) * 0.3 + vnoise(p * 4.01 + 3.3) * 0.15; }
    // brightness goes in steps, the hue never moves (rounding red, green and blue apart split one stone color into green
    // and pink blotches, like camouflage); a small ordered dither softens each step the way pixel art does
    float bayer(vec2 p){ vec2 q = mod(floor(p), 4.0); vec2 h = mod(q, 2.0); vec2 g = floor(q * 0.5);
      return (4.0 * mod(h.x * 2.0 + h.y * 3.0, 4.0) + mod(g.x * 2.0 + g.y * 3.0, 4.0) + 0.5) / 16.0; }
    vec3 steps(vec3 c, float n, vec2 at){ float y = max(dot(c, vec3(0.299, 0.587, 0.114)), 0.001);
      float q = pow(y, 0.6) * n; q = floor(q) + smoothstep(0.3, 0.7, fract(q) + (bayer(at) - 0.5) * 0.5); return c * (pow(q / n, 1.6667) / y); }
    // bright light rolls off softly and keeps its hue
    vec3 roll(vec3 c){ float m = max(c.r, max(c.g, c.b)); if (m <= 0.6) return max(c, 0.0); float k = 0.6 + 0.34 * (1.0 - exp((0.6 - m) / 0.7)); vec3 h = max(c, 0.0) * (k / m); return mix(h, vec3(dot(h, vec3(0.299, 0.587, 0.114)) * 0.5 + k * 0.5), smoothstep(0.8, 5.0, m) * 0.55); } // and very strong light washes toward white, as film does, never to neon
    vec3 lift(vec3 c){ return pow(max(c, 0.0), vec3(0.6)) * 0.84; } // people and things come up out of the dark
    float ld(vec2 uv){ float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return (2.0 * near * far) / (far + near - z * (far - near)); }
    void main(){
      vec2 px = vUv * res;
      vec2 id = floor(px / cell);
      vec2 cuv = (id + 0.5) * cell / res;
      vec2 o = cell / res;
      vec4 sc = texture2D(tScene, cuv);
      vec3 c = roll(sc.rgb);
      float isFloor = step(0.25, sc.a) * step(sc.a, 0.75); // the floor writes alpha 0.5 (see markFloor)
      float isPerson = step(0.78, sc.a) * step(sc.a, 0.92); // people write alpha 0.85 (see markPerson)
      float isWall = step(0.935, sc.a) * step(sc.a, 0.985); // walls write 0.96 (see markAlpha)
      float isLeaf = step(0.06, sc.a) * step(sc.a, 0.2); // leaves write 0.12
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      // outlines: depth jumps between neighbouring cells become directional glyphs
      float d = ld(cuv);
      float gx = ld(cuv + vec2(o.x, 0.0)) - ld(cuv - vec2(o.x, 0.0));
      float gy = ld(cuv + vec2(0.0, o.y)) - ld(cuv - vec2(0.0, o.y));
      float edge = length(vec2(gx, gy)) / max(d, 0.001);
      float gi; vec3 col;
      float sil = 0.0; // a dark ring on the ground round things standing up (see below)
      // no straight outline characters (user, Dec 17: "less straight edges"): where something stands out against what
      // is behind it, the cell gets a denser letter and a rim of light in its own colour, like a lit silhouette
      float rim = (edge > 0.09 && d < far * 0.9 && !(bgBlank > 0.5 && d > far * 0.97)) ? clamp(edge * 6.0, 0.0, 1.0) : 0.0;
      if (isFloor > 0.5) {
        // the floor (user, Dec 17: "hard to see, hard to navigate"): a calm, regular field of small marks in the
        // floor's own colour, so people, walls and things stand out against it. Shadow darkens it and thins the marks.
        float t = smoothstep(0.004, 0.42, l);
        // organic, not geometric (user, Dec 17: "no geometric patterns, more biometric"): marks drift in soft
        // cell-like clusters and veins, like moss or skin under a lens, never a grid
        float n = fbm(id * 0.11) * 0.65 + fbm(id * 0.37 + 7.3) * 0.35;
        float vein = 1.0 - abs(fbm(id * 0.06 + 3.1) - 0.5) * 2.0;
        float k = n + smoothstep(0.82, 0.97, vein) * 0.35;
        // background texture (user, Dec 17: "we lack background texture", the @ansenjeo videos): the floor is a full
        // field of letters again, and their weight follows the floor's own pattern (flagstone joints, terrazzo chips,
        // tile grout, wear) read from the lit scene, so the ground reads as a textured surface made of type
        float lF = dot(texture2D(tScene, cuv + vec2(o.x, 0.0)).rgb + texture2D(tScene, cuv + vec2(0.0, o.y)).rgb, vec3(0.1495, 0.2935, 0.057));
        float grain = clamp(abs(l - lF) * 9.0, 0.0, 1.0);
        float rel = clamp(l / max(lF, 0.02) - 0.85, 0.0, 0.6);
        // worn stones under the type: a soft cellular pattern (Voronoi, in letter cells) gives every patch of ground
        // its own weight of letters, with darker, thinner joints between, like the @ansenjeo ground
        vec2 sp = id * 0.16; vec2 sc = floor(sp); float f1 = 9.0, f2 = 9.0; float sid = 0.0;
        for (int yy = -1; yy <= 1; yy++) for (int xx = -1; xx <= 1; xx++) {
          vec2 cc = sc + vec2(float(xx), float(yy));
          vec2 pt = cc + vec2(hsh(cc), hsh(cc + 17.0)) * 0.8 + 0.1;
          float dd = length(sp - pt);
          if (dd < f1) { f2 = f1; f1 = dd; sid = hsh(cc + 5.0); } else if (dd < f2) f2 = dd;
        }
        // an office, not a castle (user, Dec 18: "these floor tiles look medieval"): no stones under the type; the
        // letters lie in an even field and the floor's own texture (carpet tiles, vinyl, polished concrete) gives the pattern
        float joint = 0.0 * (f2 - f1); sid = 0.5;
        float stone = 0.38 + n * 0.12;
        gi = t < 0.005 ? 0.0 : clamp(floor((0.12 + t * 0.45 + stone * 0.35 + grain * 0.45 + rel * 0.3) * 6.0 * (1.0 - joint * 0.8)), 1.0, 6.0);
        // less Matrix (user, Dec 17: "looks dope but too matrix"): the ground never uses the tall, thin strokes
        // (: ; i ! 1) that line up into falling-code columns; only low, round and flat marks: . , - ~ = +
        gi = gi < 1.5 ? 1.0 : gi < 2.5 ? 2.0 : gi < 3.5 ? 5.0 : gi < 4.5 ? 6.0 : gi < 5.5 ? 8.0 : 7.0;
        c *= 1.0 - joint * 0.5 + (sid - 0.5) * 0.3;
        // readable silhouettes (AUTOPILOT 2, the world as true ASCII): ground cells right beside something standing
        // nearer (a person, a desk, a wall) drop to a dark, sparse ring, so every shape is cut out against the floor
        // like an ASCII sprite instead of melting into the textured ground. Four depth reads, floor cells only.
        float dn = max(max(d - ld(cuv + vec2(o.x, 0.0)), d - ld(cuv - vec2(o.x, 0.0))), max(d - ld(cuv + vec2(0.0, o.y)), d - ld(cuv - vec2(0.0, o.y))));
        sil = smoothstep(0.035, 0.11, dn / max(d, 0.001)) * step(d, far * 0.97);
        if (sil > 0.5) gi = 1.0;
        // the ground's letters are scattered like grain, not ruled into lines, and nothing jumps where the weight changes
        if (clean > 0.5) {
          float hr = hsh(id + 41.0), hw = hsh(id + 9.0);
          float w = clamp(t * 0.6 + n * 0.5 + (hw - 0.5) * 0.5, 0.0, 1.0);
          gi = hr < 0.45 ? 0.0 : w < 0.35 ? 1.0 : w < 0.55 ? 2.0 : w < 0.7 ? 5.0 : w < 0.85 ? 6.0 : 7.0;
          if (sil > 0.5) gi = 0.0;
        }
        col = c * mix(vec3(1.15, 1.16, 1.17), vec3(1.2, 1.14, 1.04), warmth * 0.5) + vec3(0.015, 0.012, 0.008) * warmth; // stale office light with a little warmth left (user, Dec 18: "offices aren't warm, they're stale; I want a mix")
        col *= 1.0 - sil * 0.6; // marks a shade lighter than the ground, not neon on black // warm (user, Dec 17: "the floor feels cold")
      } else {
        // everything standing up (people, walls, counters, machines, plants): dense letters by brightness, no random
        // jitter, so a body or a counter reads as one solid shape
        float t = smoothstep(0.015, 0.6, l);
        if (bgBlank > 0.5 && d > far * 0.97) t = 0.0;
        float lN = dot(texture2D(tScene, cuv + vec2(o.x, 0.0)).rgb + texture2D(tScene, cuv + vec2(0.0, o.y)).rgb, vec3(0.1495, 0.2935, 0.057));
        float detail = abs(l - lN);
        float tt = t > 0.0 ? 0.35 + pow(t, 0.9) * 0.6 + detail * 1.5 + rim * 0.25 : 0.0;
        // true ASCII shapes (AUTOPILOT 2): like a hand-drawn ASCII sprite, a thing's edge is drawn in its densest letters
        // and its flat inside a step lighter, so a desk, a wall or a person reads by its outline first. No straight
        // outline characters (user, Dec 17): the edge is the same letters, only heavier.
        float plain = (1.0 - smoothstep(0.02, 0.07, detail)) * (1.0 - smoothstep(0.05, 0.3, rim));
        tt = tt > 0.0 ? tt * (1.0 - plain * 0.16) + smoothstep(0.2, 0.8, rim) * 0.12 : 0.0;
        gi = floor(clamp(tt, 0.0, 0.999) * nRamp);
        // the material decides the letter (AUTOPILOT 2): walls are laid in blocky letters like brickwork (= # H M),
        // leaves are sprigs and curls (, * % &), so a wall, a plant and a person read apart even in the same colour
        if (isWall > 0.5 && tt > 0.0) gi = tt < 0.42 ? ${gIx("=")} : tt < 0.6 ? ${gIx("#")} : tt < 0.8 ? ${gIx("H")} : ${gIx("M")};
        if (isLeaf > 0.5 && tt > 0.0) gi = tt < 0.4 ? ${gIx(",")} : tt < 0.58 ? ${gIx("*")} : tt < 0.76 ? ${gIx("%")} : ${gIx("&")};
        // CLEAN: letters by shape (Acerola's idea, done cheaply): read the light in the cell's four quarters and, where
        // it changes inside the cell (an edge, a fold, a highlight), pick the letter whose shape matches it at the same
        // density, so outlines and surfaces are drawn by the letters themselves. Flat cells keep their ramp letter.
        if (clean > 0.5 && tt > 0.0 && isWall < 0.5 && isLeaf < 0.5) {
          vec2 q = o * 0.25;
          vec4 ql = vec4(dot(texture2D(tScene, cuv + vec2(-q.x, q.y)).rgb, vec3(0.299, 0.587, 0.114)), dot(texture2D(tScene, cuv + vec2(q.x, q.y)).rgb, vec3(0.299, 0.587, 0.114)),
                         dot(texture2D(tScene, cuv + vec2(-q.x, -q.y)).rgb, vec3(0.299, 0.587, 0.114)), dot(texture2D(tScene, cuv + vec2(q.x, -q.y)).rgb, vec3(0.299, 0.587, 0.114)));
          float qm = (ql.x + ql.y + ql.z + ql.w) * 0.25;
          float spread = max(max(ql.x, ql.y), max(ql.z, ql.w)) - min(min(ql.x, ql.y), min(ql.z, ql.w));
          if (spread > max(0.05, qm * 0.35)) {
            vec4 want = clamp(tt * ql / max(qm, 0.01), 0.0, 1.2);
            float best = 1e9; float bi = gi;
            for (int i = 1; i < ${GLYPHS.length}; i++) { vec4 dv = gShape[i] - want; float e = dot(dv, dv); if (e < best) { best = e; bi = float(i); } }
            gi = bi;
          }
        }
        col = c * (2.1 + rim * 0.9) + 0.03;
      }
      vec2 f = fract(px / cell);
      // ---- detail pass (user, Dec 17: "shaders expanded 10x with more detail", "visually stunning", FPS kept high) ----
      // 1) every pixel of a letter takes the colour of the scene right under it, not one flat colour per cell, so light,
      //    shadow and texture run smoothly across and inside the letters
      vec3 cp = roll(texture2D(tScene, vUv).rgb);
      if (detail > 0.01) col = mix(col, col * (cp + 0.02) / (c + 0.02), 0.55 * detail);
      // 2) contact shadow (screen-space AO): cells sunk behind something nearer get darker, so objects sit on the floor
      float ao = 1.0;
      if (detail > 0.3) {
        float occ = 0.0;
        occ += clamp((d - ld(cuv + vec2(o.x * 2.0, 0.0))) * 0.35, 0.0, 1.0);
        occ += clamp((d - ld(cuv - vec2(o.x * 2.0, 0.0))) * 0.35, 0.0, 1.0);
        occ += clamp((d - ld(cuv + vec2(0.0, o.y * 2.0))) * 0.35, 0.0, 1.0);
        occ += clamp((d - ld(cuv - vec2(0.0, o.y * 2.0))) * 0.35, 0.0, 1.0);
        ao = 1.0 - min(occ * 0.14, 0.3) * detail;
      }
      // 3) glints: the brightest points (chrome, glass, lamps) catch the light now and then with a star
      float hb = hsh(id + floor(time * 2.5));
      bool glint = detail > 0.5 && isFloor < 0.5 && l > 0.55 && hb > 0.985;
      if (glint) { gi = nRamp - 1.0; col = mix(col, vec3(1.0, 0.96, 0.85), 0.6); }
      // 4) dust in the light: a few slow motes drift through bright pools on the floor
      float mote = 0.0;
      if (detail > 0.5 && isFloor > 0.5) {
        vec2 drift = id + vec2(time * 0.7, -time * 0.45);
        float hm = hsh(floor(drift));
        mote = step(0.992, hm) * smoothstep(0.25, 0.6, l);
        if (mote > 0.0) gi = 2.0;
      }
      float m = texture2D(tGlyph, vec2((gi + f.x) / nGlyph, f.y)).r;
      // 5) letters cast a small shadow down and to the right, so they read as raised type, not a flat print
      float ms = detail > 0.01 ? texture2D(tGlyph, vec2((gi + clamp(f.x - 0.11, 0.0, 1.0)) / nGlyph, clamp(f.y + 0.11, 0.0, 1.0))).r : 0.0;
      // a faint wash of each cell's own colour behind the glyph keeps lit rooms readable without losing the ASCII look
      vec3 wash = isFloor > 0.5 ? c * mix(vec3(0.76, 0.75, 0.73), vec3(0.8, 0.72, 0.6), warmth) : c * (paint + 0.22); // the floor sits back, things standing up come forward
      // glow: bright things (neon, screens, lamps, lit glyphs) spill soft light onto the cells around them
      // only things standing up glow (the floor's own brightness never blooms)
      vec3 g = vec3(0.0);
      vec2 taps[8]; taps[0] = vec2(2.0, 0.0); taps[1] = vec2(-2.0, 0.0); taps[2] = vec2(0.0, 2.0); taps[3] = vec2(0.0, -2.0);
      taps[4] = vec2(3.0, 3.0); taps[5] = vec2(-3.0, -3.0); taps[6] = vec2(3.0, -3.0); taps[7] = vec2(-3.0, 3.0);
      // 4 taps (was 8): the glow is per cell anyway, and every tap runs on every pixel (FPS, user Dec 17)
      for (int i = 0; i < 4; i++) { vec4 s4 = texture2D(tScene, cuv + taps[i] * o); float fl = step(0.25, s4.a) * step(s4.a, 0.75); g += min(s4.rgb, 1.0) * (1.0 - fl); }
      g /= 4.0;
      vec3 glow = max(g - 0.35, 0.0) * 0.8;
      // 6) a wider, softer halo round strong lights (neon, signs, lamps) on HIGH and MEDIUM
      if (detail > 0.5) {
        vec3 g2 = vec3(0.0);
        for (int i = 4; i < 8; i++) { vec4 s4 = texture2D(tScene, cuv + taps[i] * o * 2.0); float fl = step(0.25, s4.a) * step(s4.a, 0.75); g2 += min(s4.rgb, 1.0) * (1.0 - fl); }
        glow += max(g2 / 4.0 - 0.45, 0.0) * 0.55 * detail;
      }
      // a soft vignette pulls the eye to the middle, where you are
      vec2 vq = vUv - 0.5; float vig = 1.0 - dot(vq, vq) * 0.55;
      // the backing light under the letters is smooth per pixel too, so floors read as light, not as blocks
      if (detail > 0.01) wash = mix(wash, isFloor > 0.5 ? cp * mix(vec3(0.76, 0.75, 0.73), vec3(0.8, 0.72, 0.6), warmth) : cp * (paint + 0.22), detail);
      wash *= 1.0 - sil * 0.55;
      // CLEAN = high fidelity, painted ASCII (user, Dec 20: "clean meaning high fidelity", "the painted ASCII look" of the
      // game samples): finer letters (smaller cells, below) over the lit scene itself, so every surface reads as a
      // painting made of type; letters carry the scene's colour pixel by pixel, a touch brighter than the paint under them
      if (clean > 0.5) {
        float up = isPerson; // cloth, skin and hair read as themselves, never as a black cut-out
        vec3 cl = up > 0.5 ? lift(cp) : cp;
        wash = cl * (isFloor > 0.5 ? 0.86 : 0.9);
        // the pixel half of the mix (user, Dec 21, the pixel-art clip: "a mix of pixel and ASCII"): under the letters the
        // scene is painted in chunky pixels, two to a letter cell, in a limited palette, so the backing reads as pixel art
        float pxs = max(2.0, cell * 0.5);
        vec2 pc = (floor(px / pxs) + 0.5) * pxs / res;
        vec4 ps = texture2D(tScene, pc); ps.rgb = roll(ps.rgb);
        vec3 pcol = steps(up > 0.5 ? lift(ps.rgb) : ps.rgb, 14.0, px / pxs);
        wash = mix(wash, pcol * (isFloor > 0.5 ? 0.86 : 0.9), isFloor > 0.5 ? 0.6 : 0.8);
        wash *= 1.0 - sil * 0.35;
        // the letters are woven into the paint instead of printed over it: faint on the ground, clearer on things
        vec3 ink = cl * (isFloor > 0.5 ? 0.98 : 1.3) + (isFloor > 0.5 ? 0.0 : 0.03);
        col = isFloor > 0.5 ? ink : mix(col, ink, 0.7);
      }
      // 8) glitter, toned down (user, Dec 17: "looks crazy, Matrix; less Matrix, more like the videos I sent"):
      //    letters keep the scene's own colour, as in the @ansenjeo game. Only the bright highlights on things
      //    standing up get a faint pearly shimmer, and now and then one catches the light in its own colour.
      //    The floor gets none.
      // people read first: their letters are a little richer and brighter than the furniture around them
      if (isPerson > 0.5) {
        float lp = dot(col, vec3(0.299, 0.587, 0.114));
        col = max(mix(vec3(lp), col, 1.06) * 1.05, 0.0);
        // people stand out against dark floors (fire-clip art): a dark suit never sinks below a readable floor of light,
        // and the cells on a person's outline (a neighbour that is not them) get a warm light rim
        col = max(col, vec3(0.1, 0.1, 0.125) + col * 0.6);
        float pa = 0.0, lit = 0.0, shade = 0.0;
        for (int k = 0; k < 4; k++) {
          vec2 dv = k == 0 ? vec2(o.x, 0.0) : k == 1 ? vec2(-o.x, 0.0) : k == 2 ? vec2(0.0, o.y) : vec2(0.0, -o.y);
          float na = texture2D(tScene, cuv + dv).a;
          float off = 1.0 - step(0.78, na) * step(na, 0.92);
          pa += off;
          // one side of the body catches the light and the other falls away (user, Dec 22, the Corruptus clip)
          if (k == 1 || k == 2) lit += off; else shade += off;
        }
        float pedge = clamp(pa * 0.5, 0.0, 1.0);
        vec3 rimc = mix(vec3(0.8, 0.92, 1.0), vec3(1.0, 0.74, 0.5), warmth);
        col += rimc * clamp(lit * 0.6, 0.0, 1.0) * 0.45;
        col *= 1.0 - clamp(shade * 0.5, 0.0, 1.0) * (1.0 - min(1.0, lit)) * 0.3;
        if (pedge > 0.0) gi = max(gi, nRamp - 3.0);
      }
      if (isFloor < 0.5 && clean < 0.5) {
        float lum = dot(col, vec3(0.299, 0.587, 0.114));
        float hi = smoothstep(0.55, 1.0, lum);
        float ph = hsh(id) * 6.2832 + time * 0.6;
        vec3 iri = 0.5 + 0.5 * cos(ph + vec3(0.0, 2.094, 4.189));
        col = mix(col, col * (0.85 + iri * 0.3), 0.35 * hi);
        float tw = hsh(id * 1.7 + floor(time * 3.0 + hsh(id + 3.1) * 3.0));
        col += col * smoothstep(0.994, 1.0, tw) * hi * 0.9;
      }
      // on the ground the letters are only a shade lighter: no drop shadows there (they read as dirt)
      vec3 outc = mix(wash * (1.0 - ms * (isFloor > 0.5 && clean > 0.5 ? 0.0 : clean > 0.5 ? 0.3 : 0.55) * detail), col, m) * ao + glow;
      if (mote > 0.0) outc += vec3(1.0, 0.85, 0.6) * m * 0.5;
      // 7) film grade: deep plum-indigo in the shadows, warm amber in the light, a gentle S-curve for punch
      float lo = dot(outc, vec3(0.299, 0.587, 0.114));
      vec3 graded = outc + mix(vec3(0.018, 0.0, 0.035), vec3(0.02, 0.008, -0.02) * warmth, smoothstep(0.05, 0.6, lo)) * detail;
      graded = mix(graded, graded * graded * (3.0 - 2.0 * graded), 0.25 * detail);
      // 8) lamp-lit split tone (user, Dec 21, a pixel-art RPG clip: "lighting is key"): away from a lamp the room sinks into
      // cool moonlit indigo, inside a lamp's pool it glows warm amber, so every light reads as a pool in the dark
      float pool = smoothstep(0.12, 0.55, lo);
      vec3 cool = graded * vec3(0.78, 0.86, 1.14) + vec3(0.006, 0.01, 0.03);
      vec3 warm = graded * vec3(1.05, 0.98, 0.86) + vec3(0.02, 0.01, 0.0) * pool;
      graded = mix(graded, mix(cool, warm, pool), 0.6 * warmth);
      // lamps are warm white, not orange: lamp light keeps some of the color of what it falls on
      graded = mix(vec3(dot(graded, vec3(0.299, 0.587, 0.114))), graded, isPerson > 0.5 ? 0.86 : 1.0 - 0.3 * warmth);
      gl_FragColor = vec4(clamp(graded, 0.0, 1.0) * vig, 1.0);
    }`,
};

let personPaint = false;
function mat(color: number, emissive = 0, ei = 1) {
  // furniture is never pure black: under the lower camera you see its sides, and black sides read as holes
  if (!emissive && !personPaint) { const m = Math.max((color >> 16) & 255, (color >> 8) & 255, color & 255); if (m < 0x70) { const c = new THREE.Color(color || 0x0a0908), k = (0x2e + m * 0.6) / Math.max(1, m || 10); color = (Math.min(255, Math.round(((color >> 16) & 255 || (m ? 0 : 10)) * k)) << 16) | (Math.min(255, Math.round(((color >> 8) & 255 || (m ? 0 : 9)) * k)) << 8) | Math.min(255, Math.round((color & 255 || (m ? 0 : 8)) * k)); void c; } }
  return new THREE.MeshStandardMaterial({ color, roughness: 0.75, metalness: 0.1, emissive, emissiveIntensity: emissive ? ei : 0 });
}

function box(w: number, h: number, d: number, m: THREE.Material) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
  mesh.position.y = h / 2;
  return mesh;
}

/** One unique model per object kind, built from simple shapes. */
const RUG_COLORS: Record<string, [string, string, string]> = {
  garnet: ["#6e1a26", "#c9963a", "#3a0d14"], teal: ["#7e1d1f", "#d9a95a", "#2e0a0b"], plum: ["#8c2f2a", "#f0d8a8", "#3a1210"],
  amber: ["#8a5412", "#f2d38a", "#4a2c08"], indigo: ["#9a2a1c", "#e8c27a", "#3e0f0a"],
};
const rugCache = new Map<string, THREE.Texture>();
const pavingCache = new Map<string, THREE.Texture>();
/** Walkway flagstone (irregular warm stones, worn) and the terrazzo round the elevators (brass border, inlaid vine). */
/** Passengers on a ride (user, Dec 19): "rider" and "kid" marks in the look become seated figures at the vehicle's seats. */
const RIDER_COATS = [0x2a3a5a, 0x6a2a2a, 0x3a5a3a, 0x5a4a2a, 0x4a2a5a, 0x2a5a5a];
function addRiders(g: THREE.Group, mods: string[], adult: Array<[number, number, number]>, kidSpots: Array<[number, number, number]>) {
  const adults = mods.filter((m) => m === "rider").length, kids = mods.filter((m) => m === "kid").length;
  const kidFree = kidSpots.slice(0, kids), overflow = Math.max(0, kids - kidSpots.length);
  const seats: Array<{ at: [number, number, number]; s: number }> = [
    ...adult.slice(0, adults + overflow).map((at) => ({ at, s: 1 })),
    ...kidFree.map((at) => ({ at, s: 0.68 })),
  ];
  seats.forEach(({ at: [x, y, z], s }, i) => {
    const coat = mat(RIDER_COATS[i % RIDER_COATS.length]);
    const torso = box(0.3 * s, 0.42 * s, 0.22 * s, coat); torso.position.set(x, y + 0.21 * s, z); g.add(torso);
    const thigh = box(0.28 * s, 0.1 * s, 0.3 * s, mat(0x1c1c22)); thigh.position.set(x, y, z + 0.12 * s); g.add(thigh);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.12 * s, 10, 8), mat([0xe0b896, 0xc08a64, 0x8a5a3a, 0xf0d0b0][i % 4])); head.position.set(x, y + 0.55 * s, z); g.add(head);
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.125 * s, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat([0x1a1410, 0x3a2414, 0x0e0e10, 0x6a4a2a][(i + 1) % 4])); hair.position.set(x, y + 0.57 * s, z - 0.01); g.add(hair);
  });
}
function scooterModel(look: string): THREE.Group {
    const [paint, engine, modStr = ""] = look.split("|");
    const mods = modStr.split(",");
    const body = ({ bianco: 0xece6d6, rosso: 0xc8322e, giallo: 0xe8c23a, azzurro: 0x6fa6d4, nero: 0x1c1d20 } as Record<string, number>)[paint] ?? 0x8fd6c2;
    const chrome = mat(0xc8ccd2);
    const g = new THREE.Group();
    if (mods.includes("cart")) {
      // a golf cart (user, Dec 18): a low body in the paint, a bench for two, a white canopy on four posts, a steering
      // wheel, four small wheels, and the same headlight fan and tail glow; facing +z, rider on the bench
      const body0 = box(1.05, 0.32, 1.7, mat(body)); body0.position.set(0, 0.36, 0.05); g.add(body0);
      const hood = box(1.0, 0.22, 0.5, mat(body)); hood.position.set(0, 0.6, 0.62); hood.rotation.x = -0.18; g.add(hood);
      const bench = box(0.96, 0.12, 0.46, mat(0x3a2a20)); bench.position.set(0, 0.7, -0.22); g.add(bench);
      const back = box(0.96, 0.42, 0.1, mat(0x3a2a20)); back.position.set(0, 0.95, -0.46); g.add(back);
      const roof = box(1.15, 0.06, 1.5, mat(0xf2efe6)); roof.position.set(0, 1.75, -0.02); g.add(roof);
      for (const [x, z] of [[-0.5, 0.55], [0.5, 0.55], [-0.5, -0.6], [0.5, -0.6]]) { const post = box(0.05, 1.05, 0.05, chrome); post.position.set(x, 1.22, z); g.add(post); }
      const col = box(0.05, 0.4, 0.05, mat(0x222222)); col.position.set(-0.22, 0.9, 0.32); col.rotation.x = -0.5; g.add(col);
      const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.025, 6, 16), mat(0x222222)); wheel.position.set(-0.22, 1.06, 0.22); wheel.rotation.x = -1.0; g.add(wheel);
      for (const [x, z] of [[-0.5, 0.6], [0.5, 0.6], [-0.5, -0.55], [0.5, -0.55]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.19, 0.14, 14), mat(0x161616)); w.rotation.z = Math.PI / 2; w.position.set(x, 0.19, z); g.add(w); }
      if (mods.includes("whitewall")) for (const [x, z] of [[-0.5, 0.6], [0.5, 0.6], [-0.5, -0.55], [0.5, -0.55]]) { const ww = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 6, 16), mat(0xf2efe6)); ww.rotation.y = Math.PI / 2; ww.position.set(x + Math.sign(x) * 0.075, 0.19, z); g.add(ww); }
      if (mods.includes("rack")) { const rk = box(0.9, 0.04, 0.35, chrome); rk.position.set(0, 0.62, -0.95); g.add(rk); }
      if (mods.includes("screen")) { const sw = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.7), new THREE.MeshStandardMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.3, side: THREE.DoubleSide })); sw.position.set(0, 1.35, 0.55); sw.rotation.x = -0.15; g.add(sw); }
      for (const x of [-0.35, 0.35]) { const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 10), mat(0xfff4c8, 0xfff4c8, 3)); hl.rotation.x = Math.PI / 2; hl.position.set(x, 0.52, 0.92); g.add(hl); }
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 4.2), new THREE.MeshBasicMaterial({ map: beamTexture(), color: 0xffe9b0, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
      beam.rotation.x = -Math.PI / 2; beam.position.set(0, 0.03, 0.95 + 2.1); beam.renderOrder = 3; g.add(beam);
      for (const x of [-0.4, 0.4]) { const tail = box(0.12, 0.07, 0.04, mat(0xff2a2a, 0xff2a2a, 2.5)); tail.position.set(x, 0.42, -0.8); g.add(tail); }
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.9), new THREE.MeshBasicMaterial({ map: beamTexture(true), color: 0xff3030, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.rotation.x = -Math.PI / 2; glow.position.set(0, 0.03, -1.15); glow.renderOrder = 3; g.add(glow);
      // four up: one beside you on the bench, two on a rear bench behind it
      addRiders(g, mods, [[0.25, 0.76, -0.22], [-0.25, 0.62, -0.78], [0.25, 0.62, -0.78]], []);
      g.userData.color = look;
      return g;
    }
    if (mods.includes("ape")) {
      // the B1 crews' three-wheel cargo truck (user, Dec 19: "the piaggio Ape for the basement crews for deliveries,
      // some electric some gas"): a rounded little cab over one front wheel with a windscreen, the driver inside, and a
      // flat cargo bed behind on two wheels with crates and a tarp; facing +z
      const cab = box(0.78, 0.82, 0.72, mat(body)); cab.position.set(0, 0.78, 0.38); g.add(cab);
      const nose = new THREE.Mesh(new THREE.SphereGeometry(0.4, 12, 8), mat(body)); nose.scale.set(0.98, 0.95, 0.55); nose.position.set(0, 0.72, 0.72); g.add(nose);
      const roofC = box(0.82, 0.08, 0.76, mat(0xf2efe6)); roofC.position.set(0, 1.22, 0.38); g.add(roofC);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.34), new THREE.MeshStandardMaterial({ color: 0xbfdcf0, transparent: true, opacity: 0.45, side: THREE.DoubleSide, emissive: 0x223344, emissiveIntensity: 0.4 }));
      glass.position.set(0, 1.0, 0.96); glass.rotation.x = -0.12; g.add(glass);
      const bed = box(0.92, 0.1, 1.15, mat(0x5a4a38)); bed.position.set(0, 0.44, -0.62); g.add(bed);
      for (const x of [-0.46, 0.46]) { const side = box(0.04, 0.26, 1.15, mat(body)); side.position.set(x, 0.62, -0.62); g.add(side); }
      const gate = box(0.92, 0.26, 0.04, mat(body)); gate.position.set(0, 0.62, -1.2); g.add(gate);
      if (!mods.includes("rider") && !mods.includes("kid") && !mods.includes("empty")) {
        const crateA = box(0.42, 0.34, 0.42, mat(0xa47a48)); crateA.position.set(-0.2, 0.66, -0.4); g.add(crateA);
        const crateB = box(0.38, 0.28, 0.38, mat(0x8d6a40)); crateB.position.set(0.22, 0.63, -0.85); g.add(crateB);
        const tarp = box(0.4, 0.06, 0.4, mat(0x3a5a3a)); tarp.position.set(-0.2, 0.86, -0.4); g.add(tarp);
      }
      // three in the back, two kids perched on the sides of the front (user, Dec 19)
      addRiders(g, mods, [[-0.24, 0.5, -0.45], [0.24, 0.5, -0.45], [0, 0.5, -0.92]], [[-0.5, 0.42, 0.42], [0.5, 0.42, 0.42]]);
      const wheelGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.13, 14);
      const fw = new THREE.Mesh(wheelGeo, mat(0x161616)); fw.rotation.z = Math.PI / 2; fw.position.set(0, 0.2, 0.62); g.add(fw);
      for (const x of [-0.42, 0.42]) { const w = new THREE.Mesh(wheelGeo, mat(0x161616)); w.rotation.z = Math.PI / 2; w.position.set(x, 0.2, -0.82); g.add(w); }
      const hl = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 10), mat(0xfff4c8, 0xfff4c8, 3)); hl.rotation.x = Math.PI / 2; hl.position.set(0, 0.62, 0.95); g.add(hl);
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 3.8), new THREE.MeshBasicMaterial({ map: beamTexture(), color: 0xffe9b0, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
      beam.rotation.x = -Math.PI / 2; beam.position.set(0, 0.03, 0.95 + 1.9); beam.renderOrder = 3; g.add(beam);
      for (const x of [-0.38, 0.38]) { const tail = box(0.1, 0.07, 0.04, mat(0xff2a2a, 0xff2a2a, 2.5)); tail.position.set(x, 0.5, -1.23); g.add(tail); }
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 0.8), new THREE.MeshBasicMaterial({ map: beamTexture(true), color: 0xff3030, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.rotation.x = -Math.PI / 2; glow.position.set(0, 0.03, -1.55); glow.renderOrder = 3; g.add(glow);
      if (engine === "gas") {
        const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.4, 8), chrome); pipe.rotation.x = Math.PI / 2; pipe.position.set(0.3, 0.24, -0.3); g.add(pipe);
        const puffs: THREE.Mesh[] = [];
        for (let i = 0; i < 5; i++) { const pf = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshBasicMaterial({ color: 0xd8d4cc, transparent: true, opacity: 0 })); pf.userData.t = i / 5; puffs.push(pf); g.add(pf); }
        g.userData.puffs = puffs;
      }
      g.userData.color = look;
      return g;
    }
    const shell = new THREE.Mesh(new THREE.SphereGeometry(0.42, 14, 10), mat(body)); shell.scale.set(0.75, 0.55, 1.25); shell.position.set(0, 0.42, -0.25); g.add(shell);
    const board = box(0.4, 0.06, 0.7, mat(0x2a2a2a)); board.position.set(0, 0.22, 0.15); g.add(board);
    const apron = box(0.42, 0.7, 0.1, mat(body)); apron.position.set(0, 0.5, 0.55); apron.rotation.x = -0.15; g.add(apron);
    const seat = box(0.34, 0.1, 0.62, mat(0x4a3424)); seat.position.set(0, 0.72, -0.25); g.add(seat);
    const stem = box(0.06, 0.5, 0.06, mat(0xb8b8b8)); stem.position.set(0, 0.95, 0.6); g.add(stem);
    const bar = box(0.62, 0.05, 0.06, mat(0xb8b8b8)); bar.position.set(0, 1.18, 0.6); g.add(bar);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 12), mat(0xfff4c8, 0xfff4c8, 3)); lamp.rotation.x = Math.PI / 2; lamp.position.set(0, 1.08, 0.66); g.add(lamp);
    for (const z of [0.62, -0.62]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.1, 14), mat(0x161616)); w.rotation.z = Math.PI / 2; w.position.set(0, 0.17, z); g.add(w); }
    if (mods.includes("whitewall")) for (const z of [0.62, -0.62]) { const ww = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.025, 6, 16), mat(0xf2efe6)); ww.rotation.y = Math.PI / 2; ww.position.set(0.055, 0.17, z); g.add(ww); }
    if (mods.includes("rack")) { const rk = box(0.3, 0.03, 0.3, chrome); rk.position.set(0, 0.8, -0.68); g.add(rk); }
    if (mods.includes("spare")) { const sp = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 14), mat(0x161616)); sp.rotation.x = Math.PI / 2; sp.position.set(0, 0.55, -0.82); g.add(sp); }
    if (mods.includes("screen")) { const sw = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.36), new THREE.MeshStandardMaterial({ color: 0xcfe6ff, transparent: true, opacity: 0.35, side: THREE.DoubleSide })); sw.position.set(0, 1.36, 0.66); sw.rotation.x = -0.25; g.add(sw); }
    if (engine === "gas") {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.06, 0.5, 8), chrome); pipe.rotation.x = Math.PI / 2; pipe.position.set(0.2, 0.2, -0.55); g.add(pipe);
      const puffs: THREE.Mesh[] = [];
      for (let i = 0; i < 5; i++) { const pf = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 5), new THREE.MeshBasicMaterial({ color: 0xd8d4cc, transparent: true, opacity: 0 })); pf.userData.t = i / 5; puffs.push(pf); g.add(pf); }
      g.userData.puffs = puffs;
    }
    // lights (user, Dec 18, the ascii_gaming driving clips: "don't forget the lights"): the headlight throws a warm
    // fan of light down the floor ahead, and a red tail lamp glows behind, so a rider reads at a glance; both are
    // additive ground decals (no real light, so FPS holds) that the ASCII pass turns into a bright pool of letters
    {
      const beam = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 4.2), new THREE.MeshBasicMaterial({ map: beamTexture(), color: 0xffe9b0, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false }));
      beam.rotation.x = -Math.PI / 2; beam.position.set(0, 0.03, 0.75 + 2.1); beam.renderOrder = 3; g.add(beam);
      const tail = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.07, 0.04), mat(0xff2a2a, 0xff2a2a, 2.5)); tail.position.set(0, 0.62, -0.88); g.add(tail);
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.9), new THREE.MeshBasicMaterial({ map: beamTexture(true), color: 0xff3030, transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false }));
      glow.rotation.x = -Math.PI / 2; glow.position.set(0, 0.03, -1.2); glow.renderOrder = 3; g.add(glow);
    }
    // four up on a 150 (user, Dec 19): two behind you on the long seat and a little one standing on the floorboard
    addRiders(g, mods, [[0, 0.74, -0.55], [0, 0.74, -0.82], [0, 0.24, 0.18]], []);
    g.userData.color = look;
    return g;
  }
const beamCache: Record<string, THREE.Texture> = {};
/** Daylight through a window, laid on the floor: two panes split by a mullion and a transom, bright at the wall and
 *  fading into the room (v = 1 is the wall end once the plane is laid down). */
let winTex: THREE.Texture | null = null;
function windowLightTexture(): THREE.Texture {
  if (winTex) return winTex;
  const Wd = 64, Ht = 192, cv = document.createElement("canvas"); cv.width = Wd; cv.height = Ht;
  const c = cv.getContext("2d")!;
  const gr = c.createLinearGradient(0, 0, 0, Ht);
  gr.addColorStop(0, "rgba(255,255,255,0.95)"); gr.addColorStop(0.55, "rgba(255,255,255,0.55)"); gr.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = gr; c.fillRect(6, 0, Wd - 12, Ht);
  c.globalCompositeOperation = "destination-out";
  c.fillStyle = "rgba(0,0,0,0.85)";
  c.fillRect(Wd / 2 - 3, 0, 6, Ht); // mullion
  c.fillRect(0, Ht * 0.38, Wd, 7); // transom
  c.globalCompositeOperation = "source-over";
  winTex = new THREE.CanvasTexture(cv); winTex.colorSpace = THREE.SRGBColorSpace;
  return winTex;
}

/** A soft headlight fan (bright at the lamp, fading and widening away from it), or a round tail-lamp glow. */
function beamTexture(round = false): THREE.Texture {
  const k = round ? "round" : "fan";
  if (beamCache[k]) return beamCache[k];
  const S = 128, cv = document.createElement("canvas"); cv.width = S; cv.height = S;
  const c = cv.getContext("2d")!;
  if (round) {
    const gr = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
    gr.addColorStop(0, "rgba(255,255,255,0.9)"); gr.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = gr; c.fillRect(0, 0, S, S);
  } else {
    // the lamp sits at the bottom edge (v = 0 is the near end once laid on the floor): a cone opening away from it
    for (let y = 0; y < S; y++) {
      const t = y / S; // 0 far, 1 near
      const half = (0.12 + (1 - t) * 0.38) * S;
      const a = Math.pow(t, 0.7) * 0.95;
      const gr = c.createLinearGradient(S / 2 - half, 0, S / 2 + half, 0);
      gr.addColorStop(0, "rgba(255,255,255,0)"); gr.addColorStop(0.5, `rgba(255,255,255,${a})`); gr.addColorStop(1, "rgba(255,255,255,0)");
      c.fillStyle = gr; c.fillRect(S / 2 - half, y, half * 2, 1);
    }
  }
  const t = new THREE.CanvasTexture(cv);
  beamCache[k] = t;
  return t;
}
function pavingTexture(kind: string): THREE.Texture {
  const hit = pavingCache.get(kind);
  if (hit) return hit;
  const S2 = kind === "core" ? 1024 : 256;
  const cv = document.createElement("canvas"); cv.width = S2; cv.height = S2;
  const c = cv.getContext("2d")!;
  let seed = kind === "core" ? 99 : 41;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  if (kind === "core") {
    // charcoal office terrazzo: fine, even chips in quiet grays with a rare brass one, laid in big slabs with hairline
    // brass joints and one brass border (user, Dec 22: "it looks rough"; the old chips blew up into blurry gold blobs)
    c.fillStyle = "#57565a"; c.fillRect(0, 0, S2, S2);
    for (let i = 0; i < 26000; i++) { const r = rnd(); c.fillStyle = r < 0.5 ? "#626166" : r < 0.93 ? "#4c4b50" : r < 0.985 ? "#7c7a7c" : "#9a8258"; const z = 1 + rnd() * 2.2; c.fillRect(rnd() * S2, rnd() * S2, z, z); }
    c.strokeStyle = "#8d7648"; c.lineWidth = 2;
    for (let i = 1; i < 8; i++) { const v = (i / 8) * S2; c.beginPath(); c.moveTo(v, 0); c.lineTo(v, S2); c.moveTo(0, v); c.lineTo(S2, v); c.stroke(); }
    c.strokeStyle = "#c9a25a"; c.lineWidth = 9; c.strokeRect(14, 14, S2 - 28, S2 - 28); c.lineWidth = 3; c.strokeRect(34, 34, S2 - 68, S2 - 68);
  } else if (kind === "vault") {
    // Banco Ombra's vault: near-black indigo slabs, polished, with a brass line in every joint
    c.fillStyle = "#b08a48"; c.fillRect(0, 0, S2, S2);
    for (let row = 0; row < 2; row++) for (let col = 0; col < 2; col++) {
      const x = col * 128, y = row * 128; c.fillStyle = (row + col) % 2 ? "#2c2d58" : "#24254c"; c.fillRect(x + 2, y + 2, 124, 124);
      for (let i = 0; i < 34; i++) { c.fillStyle = rnd() < 0.5 ? "rgba(140,140,190,0.10)" : "rgba(10,8,30,0.16)"; c.fillRect(x + 2 + rnd() * 110, y + 2 + rnd() * 122, 6 + rnd() * 14, 1 + rnd() * 2); }
      c.fillStyle = "#c9a25a"; c.fillRect(x - 5, y - 5, 10, 10); c.fillRect(x + 123, y + 123, 10, 10);
    }
  } else {
    // large-format porcelain office tiles (user, Dec 18: "bring it back to an office setting"): 2-tile squares in a
    // light warm gray, near-identical tones, hairline grout, a faint sheen of wear down the middle of the path
    c.fillStyle = "#8f8c86"; c.fillRect(0, 0, S2, S2);
    const tones = ["#b9b5ad", "#bcb8b0", "#b6b2aa", "#bab6ae"];
    const sw = 64;
    for (let row = 0; row < S2 / sw; row++) for (let col = 0; col < S2 / sw; col++) {
      c.fillStyle = tones[Math.floor(rnd() * tones.length)];
      c.fillRect(col * sw + 1, row * sw + 1, sw - 2, sw - 2);
    }
    for (let i = 0; i < 900; i++) { c.fillStyle = rnd() < 0.6 ? "rgba(0,0,0,0.035)" : "rgba(255,255,255,0.05)"; c.fillRect(rnd() * S2, rnd() * S2, 1 + rnd() * 2, 1); }
  }
  const t = new THREE.CanvasTexture(cv);
  pavingCache.set(kind, t);
  return t;
}

function rugTexture(color: string): THREE.Texture {
  const hit = rugCache.get(color);
  if (hit) return hit;
  const [field, trim, dark] = RUG_COLORS[color] ?? RUG_COLORS.garnet;
  // a Persian rug, always in reds (user, Dec 17: "red colors not blue"; old palette names kept so saves still match)
  // (user, Dec 17): fringe, layered borders with a running vine, a lobed central medallion, corner
  // spandrels, scattered boteh (paisley) and palmettes, and abrash, the hand-dyed banding of real wool
  const W2 = 256, H2 = 192;
  const cv = document.createElement("canvas"); cv.width = W2; cv.height = H2;
  const c = cv.getContext("2d")!;
  let seed = 7; for (const ch of color) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
  const ivory = "#e9dcc0";
  // fringe at the short ends
  c.fillStyle = "#d8cdb4"; c.fillRect(0, 0, W2, H2);
  c.strokeStyle = "#bfb294"; c.lineWidth = 1;
  for (let y = 2; y < H2; y += 3) { c.beginPath(); c.moveTo(0, y); c.lineTo(8, y + (rnd() - 0.5) * 2); c.moveTo(W2, y); c.lineTo(W2 - 8, y + (rnd() - 0.5) * 2); c.stroke(); }
  const x0 = 8, x1 = W2 - 8;
  // borders: outer guard, main border, inner guard
  c.fillStyle = dark; c.fillRect(x0, 0, x1 - x0, H2);
  c.fillStyle = trim; c.fillRect(x0 + 4, 4, x1 - x0 - 8, H2 - 8);
  c.fillStyle = dark; c.fillRect(x0 + 18, 18, x1 - x0 - 36, H2 - 36);
  c.fillStyle = field; c.fillRect(x0 + 21, 21, x1 - x0 - 42, H2 - 42);
  // running vine with rosettes in the main border
  c.strokeStyle = dark; c.lineWidth = 1.5;
  const vine = (ax: number, ay: number, bx: number, by: number) => {
    const n = Math.round(Math.hypot(bx - ax, by - ay) / 14);
    for (let i = 0; i < n; i++) {
      const t0 = i / n, t1 = (i + 1) / n;
      const px = ax + (bx - ax) * t0, py = ay + (by - ay) * t0, qx = ax + (bx - ax) * t1, qy = ay + (by - ay) * t1;
      const nx = -(by - ay), ny = bx - ax, nl = Math.hypot(nx, ny) || 1, sgn = i % 2 ? 1 : -1;
      c.beginPath(); c.moveTo(px, py); c.quadraticCurveTo((px + qx) / 2 + (nx / nl) * 4 * sgn, (py + qy) / 2 + (ny / nl) * 4 * sgn, qx, qy); c.stroke();
      c.fillStyle = i % 2 ? ivory : dark; c.beginPath(); c.arc(px, py, 2.2, 0, Math.PI * 2); c.fill();
    }
  };
  vine(x0 + 11, 11, x1 - 11, 11); vine(x0 + 11, H2 - 11, x1 - 11, H2 - 11); vine(x0 + 11, 11, x0 + 11, H2 - 11); vine(x1 - 11, 11, x1 - 11, H2 - 11);
  const cx = W2 / 2, cy = H2 / 2;
  // boteh (paisley) and small palmettes scattered over the field
  const boteh = (x: number, y: number, r: number, rot: number, fill: string) => {
    c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = fill;
    c.beginPath(); c.arc(0, 0, r, 0, Math.PI * 2); c.moveTo(r, 0); c.quadraticCurveTo(r * 1.2, -r * 2.2, -r * 0.2, -r * 2.6); c.quadraticCurveTo(r * 0.2, -r * 1.2, -r, 0); c.fill();
    c.fillStyle = dark; c.beginPath(); c.arc(0, 0, r * 0.4, 0, Math.PI * 2); c.fill(); c.restore();
  };
  for (let i = 0; i < 26; i++) {
    const x = x0 + 30 + rnd() * (x1 - x0 - 60), y = 30 + rnd() * (H2 - 60);
    if (Math.hypot((x - cx) / 62, (y - cy) / 44) < 1.05) continue;
    if (rnd() < 0.55) boteh(x, y, 3 + rnd() * 2, rnd() * Math.PI * 2, rnd() < 0.5 ? trim : ivory);
    else { c.fillStyle = trim; for (let k = 0; k < 5; k++) { const a = (k / 5) * Math.PI * 2; c.beginPath(); c.ellipse(x + Math.cos(a) * 3, y + Math.sin(a) * 3, 2.6, 1.3, a, 0, Math.PI * 2); c.fill(); } c.fillStyle = dark; c.beginPath(); c.arc(x, y, 1.4, 0, Math.PI * 2); c.fill(); }
  }
  // corner spandrels: quarter medallions
  for (const [qx, qy] of [[x0 + 21, 21], [x1 - 21, 21], [x0 + 21, H2 - 21], [x1 - 21, H2 - 21]]) {
    c.fillStyle = dark; c.beginPath(); c.ellipse(qx, qy, 30, 22, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = trim; c.beginPath(); c.ellipse(qx, qy, 24, 17, 0, 0, Math.PI * 2); c.fill();
  }
  c.fillStyle = field; c.fillRect(0, 0, 0, 0);
  // central medallion: lobed rings with pendants top and bottom
  const lobed = (rx: number, ry: number, lobes: number, depth: number, fill: string) => {
    c.fillStyle = fill; c.beginPath();
    for (let i = 0; i <= 120; i++) { const a = (i / 120) * Math.PI * 2; const k = 1 + depth * Math.cos(a * lobes); const x = cx + Math.cos(a) * rx * k, y = cy + Math.sin(a) * ry * k; if (i) c.lineTo(x, y); else c.moveTo(x, y); }
    c.fill();
  };
  c.fillStyle = dark; for (const dy of [-1, 1]) { c.beginPath(); c.ellipse(cx, cy + dy * 46, 10, 7, 0, 0, Math.PI * 2); c.fill(); }
  lobed(58, 40, 12, 0.08, dark); lobed(52, 35, 12, 0.08, trim); lobed(40, 27, 8, 0.1, ivory); lobed(30, 20, 8, 0.12, field); lobed(16, 11, 6, 0.15, trim);
  c.fillStyle = dark; c.beginPath(); c.arc(cx, cy, 4, 0, Math.PI * 2); c.fill();
  // abrash: soft horizontal bands where each batch of wool took the dye a little differently, plus wear
  for (let y = 0; y < H2; y += 6 + Math.floor(rnd() * 10)) { c.fillStyle = `rgba(${rnd() < 0.5 ? "0,0,0" : "255,240,220"},${0.03 + rnd() * 0.05})`; c.fillRect(8, y, W2 - 16, 4 + rnd() * 10); }
  for (let i = 0; i < 18; i++) { const x = 20 + rnd() * (W2 - 40), y = 20 + rnd() * (H2 - 40), r = 6 + rnd() * 18; const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, "rgba(255,245,225,0.10)"); g.addColorStop(1, "rgba(0,0,0,0)"); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); }
  const t = new THREE.CanvasTexture(cv);
  rugCache.set(color, t);
  return t;
}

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
  } else if (k.startsWith("bed")) {
    g.add(box(1.5, 0.35, 2.4, mat(0x2a2d3a)));
    const mattress = box(1.35, 0.25, 2.2, mat(0x7c9bb8, 0x1c2c3c, 0.5));
    mattress.position.y = 0.4;
    g.add(mattress);
    const pillow = box(0.9, 0.18, 0.5, mat(0xe8e2d0, 0x3a3830, 0.4));
    pillow.position.set(0, 0.7, -0.8);
    g.add(pillow);
  } else if (k === "briefcase-floor") {
    const bag = box(0.7, 0.5, 0.18, mat(0x5a3418, 0x1a0c04, 0.4)); bag.position.y = 0.25; g.add(bag);
    const handle = box(0.3, 0.06, 0.06, mat(0x2a1a0c)); handle.position.y = 0.55; g.add(handle);
  } else if (k === "cash-drop") {
    // a scatter of fiat notes on the floor
    for (let i = 0; i < 5; i++) { const n = box(0.32, 0.02, 0.16, mat(0x6fbf73, 0x0a2a0c, 0.35)); n.position.set((i - 2) * 0.12, 0.02 + i * 0.01, ((i * 37) % 5 - 2) * 0.06); n.rotation.y = i * 0.7; g.add(n); }
  } else if (k === "toilet") {
    // a stall: partitions either side, a white bowl and tank
    for (const sx of [-1.4, 1.4]) { const wall = box(0.08, 1.9, 2.2, mat(0x5a6070)); wall.position.set(sx, 0.95, 0.6); g.add(wall); }
    const tank = box(0.9, 0.7, 0.3, mat(0xe8e8e8, 0x202020, 0.3)); tank.position.set(0, 0.75, -0.35); g.add(tank);
    const bowl = box(0.7, 0.45, 0.7, mat(0xf2f2f2, 0x202020, 0.3)); bowl.position.set(0, 0.23, 0.15); g.add(bowl);
  } else if (k === "sink") {
    const counter = box(1.2, 0.85, 0.6, mat(0x3a3f4c)); counter.position.y = 0.42; g.add(counter);
    const basin = box(0.6, 0.06, 0.4, mat(0xe8f4ff, 0x203040, 0.5)); basin.position.y = 0.88; g.add(basin);
    const mirror = box(0.9, 0.7, 0.04, mat(0x9fd8ff, 0x0b3a48, 0.8)); mirror.position.set(0, 1.7, 0.28); g.add(mirror);
  } else if (k.startsWith("hallsign-")) {
    // wayfinding: a sign hung from the ceiling on two rods, white letters on navy, read from both sides
    const word = `${k.split("-")[1].toUpperCase()} HALL`;
    for (const sx of [-0.7, 0.7]) { const rod = box(0.03, 0.8, 0.03, mat(0x2a2d3a)); rod.position.set(sx, 3.2, 0); g.add(rod); }
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 64;
    const c2 = cv.getContext("2d");
    if (c2) {
      c2.fillStyle = "#14203c"; c2.fillRect(0, 0, 256, 64);
      c2.fillStyle = "#35ff6a"; c2.fillRect(0, 58, 256, 6);
      c2.fillStyle = "#ffffff"; c2.font = "bold 34px monospace"; c2.textAlign = "center"; c2.textBaseline = "middle"; c2.fillText(word, 128, 30);
    }
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 0.55), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), side: THREE.DoubleSide, toneMapped: false }));
    panel.position.set(0, 2.6, 0);
    panel.rotation.x = -0.35;
    g.add(panel); g.userData.over = 2.6;
  } else if (k === "countertop") {
    g.add(counterTile());
  } else if (k.startsWith("goodstable-")) {
    const [, gk, dir] = k.split("-"), seed = o.x * 31 + o.y * 17;
    const t = gk === "dine" ? diningTable(seed) : goodsTable(gk as GoodsKind, seed);
    if (dir === "v") t.rotation.y = Math.PI / 2;
    g.add(t);
  } else if (k.startsWith("goods-")) {
    const [, gk, len, face] = k.split("-");
    g.add(goodsWall(gk as GoodsKind, Number(len), face as "n" | "s" | "e" | "w", o.x * 31 + o.y * 17));
  } else if (k === "stool") {
    const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.08, 12), mat(0x8a1f2e)); seat.position.y = 0.75; g.add(seat);
    const leg = box(0.06, 0.7, 0.06, mat(0x2a2d3a)); leg.position.y = 0.38; g.add(leg);
  } else if (k.startsWith("staff-door")) {
    // a solid door with a STAFF ONLY plate, set in the back-of-house wall
    const v = k.endsWith("-v");
    const panel = box(v ? 0.12 : 0.98, 2.6, v ? 0.98 : 0.12, mat(0x7a5438)); g.add(panel);
    for (const y of [0.75, 1.75]) { const inset = box(v ? 0.15 : 0.66, 0.76, v ? 0.66 : 0.15, mat(0x93694a)); inset.position.y = y; g.add(inset); }
    const plate = box(v ? 0.17 : 0.4, 0.12, v ? 0.4 : 0.17, mat(0xd8b060, 0xffc870, 0.6)); plate.position.y = 2.32; g.add(plate);
  } else if (k.startsWith("namesign")) {
    // the store's name in lights over its door, mounted on the wall and tipped toward the walkway
    const [, face, , ...rest] = k.split("-");
    // the shop's brand and logo (data/brands.ts), not its trade name
    const brand = brandOf(rest.join("-"));
    const name = brand.name;
    const hex = brand.logo.fg;
    // the brand's corporate mark (user, Dec 18: Cyberpunk-style corporations): emblem, own lettering, a line in Chinese
    const cv = document.createElement("canvas"); cv.width = 640; cv.height = 200;
    const c2 = cv.getContext("2d");
    if (c2 && !paintBrandMark(c2, name, 0, 0, 640, 200)) {
      c2.fillStyle = "#05060a"; c2.fillRect(0, 0, 640, 200);
      c2.fillStyle = hex; c2.font = "bold 60px monospace"; c2.textAlign = "center"; c2.textBaseline = "middle"; c2.fillText(name, 320, 100);
    }
    const holder = new THREE.Group();
    holder.rotation.y = face === "e" ? Math.PI / 2 : face === "w" ? -Math.PI / 2 : face === "n" ? Math.PI : 0;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.75), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(cv), side: THREE.DoubleSide, toneMapped: false }));
    panel.position.set(0, WALL_H - 0.75, 0.45);
    panel.rotation.x = -0.3;
    holder.add(panel);
    g.add(holder);
  } else if (k.startsWith("bladesign")) {
    // a street-style blade sign: a bracket off the wall behind, the panel hanging under it, readable from both sides of the corridor
    const word = k.split("-")[1].toUpperCase();
    const col = word === "HOMMES" ? NEON.cyan : NEON.magenta;
    const arm = box(0.06, 0.06, 1.1, mat(0x2a2d3a));
    arm.position.set(0, 2.55, -0.05);
    g.add(arm);
    for (const z of [-0.35, 0.35]) { const hook = box(0.03, 0.12, 0.03, mat(0x2a2d3a)); hook.position.set(0, 2.47, z); g.add(hook); }
    const cv = document.createElement("canvas"); cv.width = 256; cv.height = 96;
    const c2 = cv.getContext("2d");
    if (c2) {
      c2.fillStyle = "#000"; c2.fillRect(0, 0, 256, 96);
      const hex = `#${col.toString(16).padStart(6, "0")}`;
      c2.strokeStyle = hex; c2.lineWidth = 6; c2.strokeRect(5, 5, 246, 86);
      c2.fillStyle = hex; c2.font = "bold 48px monospace"; c2.textAlign = "center"; c2.textBaseline = "middle"; c2.fillText(word, 128, 50);
    }
    const tex = new THREE.CanvasTexture(cv);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.38), new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide, toneMapped: false }));
    panel.rotation.y = Math.PI / 2;
    panel.position.set(0, 2.2, 0);
    g.add(panel);
  } else if (k.startsWith("column")) {
    g.add(columnModel(WALL_H)); g.userData.tall = WALL_H;
  } else if (k.startsWith("footprint")) {
    // the ground under something big (the fountain, a garden bed): it blocks, the model itself is drawn once
  } else if (k.startsWith("gardenbed-")) {
    const [bw, bd] = k.slice(10).split("x").map(Number); g.add(gardenBed(bw, bd, o.x * 31 + o.y * 17));
  } else if (k === "fountain") {
    const f = fountainModel(3.3); g.add(f); g.userData.water = f.userData.water;
  } else if (k.startsWith("shopsign")) {
    const [, type, side] = k.split("-");
    const lamp = doorLantern(type !== "vacant"); lamp.position.z = side === "n" ? 0.35 : -0.35; g.add(lamp);
  } else if (k.startsWith("elevator") || k.startsWith("service-elevator")) {
    const svc = k.startsWith("service");
    if (svc) {
      g.add(box(1.7, 2.7, 0.3, mat(0x3a3a3a)));
      g.add(box(0.05, 2.6, 0.32, mat(0x0a0a0a)));
    } else {
      // public elevators have no doors: an open black cabin that runs up into the ceiling, so you cannot see inside it from outside
      for (const sx of [-0.8, 0.8]) { const post = box(0.12, WALL_H, 0.34, mat(0x2a2e3a)); post.position.set(sx, WALL_H / 2, 0); g.add(post); }
      const void_ = box(1.5, WALL_H, 0.1, new THREE.MeshBasicMaterial({ color: 0x000000 })); void_.position.set(0, WALL_H / 2, -0.1); g.add(void_);
      // where the car is and which way it is going, always above the opening
      const car = /^elevator-[es](\d)/.exec(k)?.[1];
      if (car) {
        const cv = document.createElement("canvas"); cv.width = 128; cv.height = 64;
        const tex = new THREE.CanvasTexture(cv);
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false }));
        plane.position.set(0, 3.3, 0.22);
        g.add(plane);
        g.userData.lift = { car: `E${car}`, cv, tex, last: "" };
      }
    }
    if (k.startsWith("elevator-w-")) g.scale.x = 0.58; // one door per tile
    if (svc) {
      const ind = box(0.5, 0.18, 0.1, mat(0x000000, NEON.amber, 4));
      ind.position.set(0, 3.0, 0.1);
      g.add(ind);
    }
  } else if (k.startsWith("stairwell")) {
    for (let i = 0; i < 5; i++) {
      const step = box(2, 0.25 + i * 0.3, 0.5, mat(0x3c3f4a));
      step.position.z = -i * 0.5 + 1;
      g.add(step);
    }
  } else if (k.startsWith("atm")) {
    g.add(atmModel());
  } else if (k.startsWith("vending")) {
    g.add(vendingModel(o.x * 31 + o.y * 17));
  } else if (k.startsWith("jobboard")) {
    // a wall board with lit notice cards
    g.add(box(1.8, 1.5, 0.15, mat(0x1c2230)));
    for (let i = 0; i < 3; i++) {
      const card = box(0.4, 0.5, 0.05, mat(0x000000, i === 1 ? NEON.amber : NEON.cyan, 1.8));
      card.position.set(-0.55 + i * 0.55, 0.85, 0.1);
      g.add(card);
    }
  } else if (k.startsWith("radio-stereo")) {
    // a stereo system: two tall speakers with a stacked deck (tape, CD, tuner) between them
    for (const sx of [-0.62, 0.62]) {
      const sp = box(0.42, 1.5, 0.45, mat(0x1a1410));
      sp.position.set(sx, 0.75, 0); g.add(sp);
      for (const [cy, cr] of [[1.15, 0.13], [0.55, 0.2]] as const) { const c = box(cr * 2, cr * 2, 0.04, mat(0x0a0a0a, NEON.cyan, 0.35)); c.position.set(sx, cy, 0.24); g.add(c); }
    }
    for (const [i, glow] of [[0, NEON.amber], [1, NEON.magenta], [2, NEON.cyan]] as const) {
      const deck = box(0.72, 0.2, 0.42, mat(0x2a2a30));
      deck.position.set(0, 0.15 + i * 0.24, 0); g.add(deck);
      const lcd = box(0.36, 0.07, 0.03, mat(0x000000, glow, 2.2)); lcd.position.set(0, 0.17 + i * 0.24, 0.22); g.add(lcd);
    }
  } else if (k.startsWith("radio")) {
    // a speaker stack with a glowing magenta dial
    g.add(box(0.9, 1.1, 0.5, mat(0x24182e)));
    const dial = box(0.5, 0.2, 0.05, mat(0x000000, NEON.magenta, 2.8));
    dial.position.set(0, 0.8, 0.27);
    g.add(dial);
    const cone = box(0.5, 0.4, 0.05, mat(0x120a1a, NEON.cyan, 0.6));
    cone.position.set(0, 0.35, 0.27);
    g.add(cone);
  } else if (k.startsWith("payphone")) {
    g.add(payphoneModel());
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
  } else if (k.startsWith("rug-")) {
    // a patterned rug: border, field and a repeating diamond, flat on the floor
    const m = /^rug-(\w+)-(\d+)x(\d+)$/.exec(k);
    const [w, h] = m ? [Number(m[2]), Number(m[3])] : [8, 6];
    const rugM = new THREE.MeshStandardMaterial({ map: rugTexture(m?.[1] ?? "garnet"), roughness: 0.95 });
    markFloor(rugM);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), rugM);
    plane.rotation.x = -Math.PI / 2;
    // every rug sits at its own height so overlapping rugs never fight for the same depth (striped glitches)
    plane.position.y = 0.02 + ((rugLayer++ % 40) * 0.0015);
    g.add(plane);
  } else if (k === "crt-tv") {
    // an 80s CRT set on a low stand (user, Dec 17: "like old CRT TVs"): wood-grain cabinet, curved glowing screen
    const stand = box(1.4, 0.5, 0.9, mat(0x3a2a1c)); stand.position.y = 0.25; g.add(stand);
    const cab = box(1.3, 1.0, 1.0, mat(0x5a3e24)); cab.position.y = 1.0; g.add(cab);
    const bezel = box(1.1, 0.82, 0.05, mat(0x1a1a1a)); bezel.position.set(0, 1.02, 0.5); g.add(bezel);
    const screen = new THREE.Mesh(new THREE.SphereGeometry(0.62, 16, 10, 0, Math.PI * 2, 0, 0.55), mat(0x0a1a2a, 0x6ab8ff, 1.6));
    screen.rotation.x = Math.PI / 2; screen.scale.set(1.25, 1, 0.25); screen.position.set(0, 1.02, 0.44); g.add(screen);
    for (const x of [-0.3, 0.3]) { const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.8, 4), mat(0xaaaaaa)); ant.position.set(x, 1.8, -0.1); ant.rotation.z = x * 1.4; g.add(ant); }
    g.userData.tvScreen = screen;
  } else if (k === "truck") {
    // a box truck backed into a bay (user, Dec 17: the dock): cab to the north, the cargo box against the dock
    const body = box(3.0, 3.0, 7.0, mat(0xd8d0c0)); body.position.set(0, 1.9, 1.2); g.add(body);
    const stripe = box(3.05, 0.35, 7.05, mat(0x000000, NEON.amber, 1.2)); stripe.position.set(0, 2.2, 1.2); g.add(stripe);
    const cab = box(2.8, 2.2, 2.4, mat(0x2a5a7a)); cab.position.set(0, 1.5, -3.6); g.add(cab);
    const glass = box(2.4, 0.8, 0.05, mat(0x111a22, 0x4a8acc, 0.8)); glass.position.set(0, 2.1, -4.82); g.add(glass);
    for (const z of [-3.6, 2.6]) for (const x of [-1.45, 1.45]) { const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.4, 12), mat(0x151515)); wheel.rotation.z = Math.PI / 2; wheel.position.set(x, 0.5, z); g.add(wheel); }
    for (const x of [-1.1, 1.1]) { const lamp = box(0.35, 0.2, 0.05, mat(0x000000, 0xff3a2a, 2.5)); lamp.position.set(x, 0.9, 4.72); g.add(lamp); }
    for (const x of [-1.0, 1.0]) { const head = box(0.4, 0.25, 0.05, mat(0x000000, 0xfff0c0, 2.5)); head.position.set(x, 1.0, -4.82); g.add(head); }
  } else if (k === "generator") {
    // a B5 backup generator: a long green steel housing on skids, louvres, an exhaust stack and a lit control panel
    const skid = box(1.7, 0.12, 1.1, mat(0x2a2a2a)); skid.position.y = 0.06; g.add(skid);
    const body = box(1.6, 1.15, 1.0, mat(0x3c5a3c)); body.position.y = 0.7; g.add(body);
    for (let i = 0; i < 5; i++) { const lv = box(0.04, 0.6, 0.02, mat(0x223322)); lv.position.set(-0.6 + i * 0.12, 0.75, 0.51); g.add(lv); }
    const panel = box(0.4, 0.3, 0.03, mat(0x111111, 0x33ff88, 0.6)); panel.position.set(0.45, 0.85, 0.52); g.add(panel);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.7, 8), mat(0x555a60)); stack.position.set(-0.55, 1.6, -0.25); g.add(stack);
  } else if (k === "pump") {
    // a B6 pump (also a tank): a blue drum on its side with a motor, pipes rising out of it and a red valve wheel
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.2, 14), mat(0x2f5f8a)); drum.rotation.z = Math.PI / 2; drum.position.y = 0.5; g.add(drum);
    const motor = box(0.4, 0.4, 0.4, mat(0x444a52)); motor.position.set(0.75, 0.4, 0); g.add(motor);
    for (const x of [-0.3, 0.3]) { const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 1.1, 8), mat(0x6a737e)); pipe.position.set(x, 1.3, 0); g.add(pipe); }
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 6, 14), mat(0xb02a2a)); wheel.position.set(0, 1.4, 0.12); g.add(wheel);
  } else if (k === "cell-bars") {
    // a run of cell bars, floor to ceiling-ish, with a rail top and bottom
    for (let i = 0; i < 4; i++) { const bar = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 6), mat(0x777c84)); bar.position.set(-0.375 + i * 0.25, 1.1, 0); g.add(bar); }
    for (const y of [0.05, 2.15]) { const rail = box(1.0, 0.06, 0.08, mat(0x555a60)); rail.position.set(0, y, 0); g.add(rail); }
  } else if (k === "quest-spot") {
    // where a quest wants you: two gold rings on the floor and a thin shaft of light over them
    for (const [r, op] of [[1.9, 0.75], [1.35, 0.4]] as const) { const ring = new THREE.Mesh(new THREE.RingGeometry(r - 0.14, r, 40), new THREE.MeshBasicMaterial({ color: 0xffc23a, transparent: true, opacity: op, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.07; g.add(ring); }
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.9, 3.4, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xffc23a, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); shaft.position.y = 1.7; g.add(shaft);
  } else if (k === "quest-box") {
    // the thing to do: an iron control box on a post, a big lit lever, gold rings round its foot
    const post = box(0.16, 0.8, 0.16, mat(0x3a3f46)); post.position.y = 0.4; g.add(post);
    const body = box(0.8, 0.8, 0.36, mat(0x5a2a22)); body.position.y = 1.15; g.add(body);
    const face = box(0.64, 0.62, 0.04, mat(0xd8b060)); face.position.set(0, 1.15, 0.2); g.add(face);
    const lever = box(0.1, 0.42, 0.1, mat(0x000000, 0xff5a2a, 2)); lever.position.set(0.12, 1.26, 0.28); lever.rotation.x = 0.4; g.add(lever);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), mat(0x000000, 0xffd040, 2.4)); lamp.position.set(-0.18, 1.34, 0.24); g.add(lamp);
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.04, 32), new THREE.MeshBasicMaterial({ color: 0xffc23a, transparent: true, opacity: 0.7, depthWrite: false })); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.07; g.add(ring);
  } else if (k === "safe-small" || k === "safe-big") {
    g.add(sizedSafe(k === "safe-big"));
  } else if (k.startsWith("vault-door")) {
    const d = vaultDoor(k.includes("-v")); g.add(d.group);
    g.userData.slide = { axis: "x", panel: d.panel, dist: 2.7, roll: 1.41 };
  } else if (k.startsWith("vault-gap")) {
    // the vault door's own tiles either side of its middle: the door itself is drawn from the middle one
    g.userData.slide = { axis: "x", panel: new THREE.Group() };
  } else if (k.startsWith("vault-boxes-")) {
    const [, , len, face] = k.split("-");
    g.add(boxWall(Number(len), face as "n" | "s" | "e" | "w", o.x * 31 + o.y * 17));
  } else if (k === "vault-gold") { g.add(goldStack(o.x * 31 + o.y * 17));
  } else if (k === "vault-cash") { g.add(cashCart(o.x * 31 + o.y * 17));
  } else if (k === "vault-table") { g.add(viewingTable());
  } else if (k === "safe") {
    // a floor safe: heavy steel box, a brass dial and handle
    const body = box(1.0, 1.1, 0.9, mat(0x3a3f46)); body.position.y = 0.55; g.add(body);
    const door = box(0.8, 0.9, 0.04, mat(0x2a2e34)); door.position.set(0, 0.55, 0.46); g.add(door);
    const dial = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.05, 14), mat(0xc8a24a, 0x3a2a08, 0.4)); dial.rotation.x = Math.PI / 2; dial.position.set(-0.15, 0.62, 0.5); g.add(dial);
    const handle = box(0.06, 0.28, 0.06, mat(0xc8a24a)); handle.position.set(0.22, 0.55, 0.5); g.add(handle);
  } else if (k === "lockers") {
    // a bank of three tall steel lockers with vents and handles
    for (let i = 0; i < 3; i++) {
      const lk = box(0.32, 2.0, 0.7, mat(i % 2 ? 0x4a6a7a : 0x557888)); lk.position.set(-0.34 + i * 0.34, 1.0, 0); g.add(lk);
      for (let v = 0; v < 3; v++) { const slot = box(0.2, 0.025, 0.02, mat(0x1a2228)); slot.position.set(-0.34 + i * 0.34, 1.75 - v * 0.06, 0.36); g.add(slot); }
      const h = box(0.04, 0.16, 0.04, mat(0xb0b8c0)); h.position.set(-0.34 + i * 0.34 + 0.09, 1.0, 0.37); g.add(h);
    }
  } else if (k === "closet") {
    // a tall wood wardrobe, two doors and brass knobs
    const body = box(1.1, 2.1, 0.7, mat(0x6a4a2c)); body.position.y = 1.05; g.add(body);
    const seam = box(0.02, 1.9, 0.02, mat(0x2a1a0c)); seam.position.set(0, 1.05, 0.36); g.add(seam);
    for (const x of [-0.08, 0.08]) { const knob = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 6), mat(0xd0a850)); knob.position.set(x, 1.05, 0.38); g.add(knob); }
    const crown = box(1.2, 0.08, 0.76, mat(0x4a321c)); crown.position.y = 2.12; g.add(crown);
  } else if (k === "crate") {
    const c = box(1.2, 1.0, 1.2, mat(0x8a6a42)); c.position.y = 0.5; g.add(c);
    for (const y of [0.15, 0.85]) { const band = box(1.22, 0.08, 1.22, mat(0x5a4228)); band.position.y = y; g.add(band); }
  } else if (k === "pallet") {
    const base = box(1.3, 0.18, 1.3, mat(0x7a5a38)); base.position.y = 0.09; g.add(base);
    const load = box(1.15, 0.8, 1.15, mat(0x3a6a8a)); load.position.y = 0.6; g.add(load);
    const wrap = box(1.17, 0.82, 1.17, mat(0xc8d8e8, 0x000000, 0)); wrap.position.y = 0.6; (wrap.material as THREE.MeshStandardMaterial).transparent = true; (wrap.material as THREE.MeshStandardMaterial).opacity = 0.25; g.add(wrap);
  } else if (k === "dock-gate") {
    // the DOCK GATE: heavy yellow-and-black barrier panels, the only way in while the city is on lockdown
    const panel = box(3.0, 2.6, 0.3, mat(0x2a2a2a)); panel.position.y = 1.3; g.add(panel);
    for (let i = 0; i < 4; i++) { const st = box(0.35, 2.6, 0.32, mat(0xf0b020, 0x000000, 0)); st.position.set(-1.2 + i * 0.8, 1.3, 0); g.add(st); }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6), mat(0xff3a2a, 0xff3a2a, 3)); lamp.position.set(0, 2.8, 0); g.add(lamp);
  } else if (k === "bay-mark") {
    // painted bay lines on the yard floor
    for (const x of [-1.9, 1.9]) { const line = box(0.12, 0.02, 7.5, mat(0xe8d040, 0xe8d040, 0.6)); line.position.set(x, 0.02, -3); g.add(line); }
  } else if (k === "barrel-fire") {
    // a refugee camp's fire barrel: a rusted oil drum with flames licking out of the top (they flicker, see the loop)
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.0, 14), mat(0x5a3220)); drum.position.y = 0.5; g.add(drum);
    for (const y of [0.2, 0.8]) { const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.43, 0.03, 6, 16), mat(0x2a1a10)); hoop.rotation.x = Math.PI / 2; hoop.position.y = y; g.add(hoop); }
    const flames = new THREE.Group(); flames.position.y = 1.0; g.add(flames);
    for (let i = 0; i < 5; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.12 + Math.random() * 0.1, 0.5 + Math.random() * 0.4, 7), mat(i % 2 ? 0xffb030 : 0xff5a1a, i % 2 ? 0xffb030 : 0xff5a1a, 3)); f.position.set((Math.random() - 0.5) * 0.4, 0.25, (Math.random() - 0.5) * 0.4); flames.add(f); }
    g.userData.flames = flames;
  } else if (k.startsWith("scooter-")) {
    // a scooter on a showroom floor (ORIGINAL PAINT): the same model you ride, standing on its center stand, lights off
    const sc = scooterModel(k.slice(8).replace(/_/g, "|"));
    sc.traverse((o) => { const m = o as THREE.Mesh; if (m.material && (m.material as THREE.Material).blending === THREE.AdditiveBlending) m.visible = false; });
    g.add(sc);
  } else if (k === "campfire") {
    // a fire made on the spot (user, Dec 18, the @ansenjeo clip: a small fire on the ground, sparks rising, a warm pool of
    // light): a ring of stones, crossed logs, low flames that flicker, and sparks that climb and wink out
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.11, 0), mat(0x4a4642)); st.position.set(Math.cos(a) * 0.36, 0.07, Math.sin(a) * 0.36); g.add(st); }
    for (const r of [0.4, -0.4, 1.2]) { const log = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.62, 6), mat(0x5a3618)); log.rotation.z = Math.PI / 2; log.rotation.y = r; log.position.y = 0.09; g.add(log); }
    const flames = new THREE.Group(); flames.position.y = 0.1; g.add(flames);
    for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(new THREE.ConeGeometry(0.09 + Math.random() * 0.06, 0.32 + Math.random() * 0.22, 7), mat(i % 2 ? 0xffc040 : 0xff5a1a, i % 2 ? 0xffc040 : 0xff5a1a, 3.4)); f.position.set((Math.random() - 0.5) * 0.18, 0.16, (Math.random() - 0.5) * 0.18); flames.add(f); }
    g.userData.flames = flames;
    const sparks = new THREE.Group(); g.add(sparks);
    for (let i = 0; i < 10; i++) { const sp = box(0.035, 0.035, 0.035, mat(0xffb030, 0xffd070, 4)); sp.userData.seed = Math.random() * 10; sparks.add(sp); }
    g.userData.sparks = sparks;
  } else if (k === "tent") {
    // a tarp tent: a low ridge of patched cloth
    const tarp = new THREE.Mesh(new THREE.ConeGeometry(1.2, 1.3, 4), mat(0x4a5a3a)); tarp.rotation.y = Math.PI / 4; tarp.position.y = 0.65; tarp.scale.set(1.3, 1, 0.9); g.add(tarp);
    const patch = box(0.5, 0.4, 0.02, mat(0x7a3a2a)); patch.position.set(0.3, 0.6, 0.62); g.add(patch);
  } else if (k === "bedroll") {
    // a bedroll and a folded blanket on the floor
    const roll = box(0.8, 0.12, 1.9, mat(0x6a4a3a)); roll.position.y = 0.06; g.add(roll);
    const blanket = box(0.7, 0.08, 0.7, mat(0x8a2a24)); blanket.position.set(0, 0.15, 0.5); g.add(blanket);
  } else if (k === "pendant") {
    // a ceiling pendant: a brass cap over a milk-glass globe, the light you walk under
    g.add(pendantModel(WALL_H)); g.add(lightBeam(WALL_H - 1.4, 1.7)); g.userData.over = WALL_H - 1.2;
  } else if (k === "floorlamp") {
    // a tall floor lamp: thin pole, warm glowing shade
    const pole = box(0.06, 1.9, 0.06, mat(0x2a2d3a)); pole.position.y = 0.95; g.add(pole);
    g.add(lightBeam(1.85, 0.9));
    const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 0.35, 12), mat(0xf2e2c0, 0xffc870, 1.6)); shade.position.y = 2.0; g.add(shade);
    const foot = box(0.35, 0.05, 0.35, mat(0x2a2d3a)); foot.position.y = 0.03; g.add(foot);
  } else if (k.startsWith("wallart-")) {
    // framed art on the wall: a block of color and a neon frame, different on each panel
    const palette = [[0xc9963a, NEON.magenta], [0x1f6b8a, NEON.cyan], [0x7a2030, NEON.amber], [0x2f6b34, NEON.cyan]][Number(k.slice(-1)) % 4];
    const frame = box(1.8, 1.1, 0.06, mat(0x000000, palette[1], 1.2)); frame.position.set(0, 1.8, -0.45); g.add(frame);
    const canvas = box(1.6, 0.9, 0.07, mat(palette[0], palette[0], 0.25)); canvas.position.set(0, 1.8, -0.44); g.add(canvas);
  } else if (k === "planter-long") {
    g.add(gardenBed(5, 1.4, o.x * 31 + o.y * 17));
  } else if (k.startsWith("paving-")) {
    // paving (user, Dec 17): its own floor for the walkways and for the ground round the elevators
    const m = /^paving-(\w+)-(\d+)x(\d+)$/.exec(k);
    const kind = m?.[1] ?? "walk";
    const [w, h] = m ? [Number(m[2]), Number(m[3])] : [6, 6];
    const tex = pavingTexture(kind).clone();
    tex.needsUpdate = true;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(kind === "core" ? 1 : w / 6, kind === "core" ? 1 : h / 6);
    const pm = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85 });
    markFloor(pm);
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(w, h), pm);
    plane.rotation.x = -Math.PI / 2;
    plane.position.y = kind === "core" ? 0.014 : 0.01; // under the rugs, the core paving over the walkways
    plane.receiveShadow = true;
    g.add(plane);
  } else if (k.startsWith("inlay-")) {
    // a neon line set into the floor along the shop fronts
    const strip = box(0.25, 0.034, 200, mat(0x000000, k.endsWith("magenta") ? NEON.magenta : NEON.cyan, 1.3));
    strip.position.y = 0.02;
    g.add(strip);
  } else if (k.startsWith("plant")) {
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.35, 0.7, 10), mat(0x5a4636));
    pot.position.y = 0.35;
    g.add(pot);
    for (let i = 0; i < 7; i++) {
      const leafM = mat(0x2f9f4a, 0x0c3a18, 0.5); markAlpha(leafM, 0.12);
      const leaf = new THREE.Mesh(new THREE.IcosahedronGeometry(0.35 + Math.random() * 0.25, 0), leafM);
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
  } else if (k === "chair-office") {
    // an office chair (user, Dec 18: "should be office chair"): five-star base on casters, a gas lift, a padded seat,
    // a tall curved back and armrests; the sitter faces +z, and the scene turns it to face its desk
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const leg = box(0.06, 0.05, 0.36, mat(0x2a2a30)); leg.position.set(Math.sin(a) * 0.17, 0.06, Math.cos(a) * 0.17); leg.rotation.y = a; g.add(leg);
      const wheel = box(0.08, 0.06, 0.08, mat(0x111114)); wheel.position.set(Math.sin(a) * 0.34, 0.03, Math.cos(a) * 0.34); g.add(wheel);
    }
    const lift = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.36, 8), mat(0x8a8f98)); lift.position.y = 0.26; g.add(lift);
    const seat = box(0.62, 0.12, 0.58, mat(0x23252c)); seat.position.y = 0.48; g.add(seat);
    const back = box(0.58, 0.72, 0.1, mat(0x23252c)); back.position.set(0, 0.92, -0.28); back.rotation.x = -0.12; g.add(back);
    const lumbar = box(0.5, 0.08, 0.04, mat(0x000000, NEON.cyan, 0.5)); lumbar.position.set(0, 0.74, -0.22); g.add(lumbar);
    for (const sx of [-0.33, 0.33]) { const arm = box(0.06, 0.06, 0.36, mat(0x3a3d46)); arm.position.set(sx, 0.7, -0.02); g.add(arm); const post = box(0.05, 0.2, 0.05, mat(0x3a3d46)); post.position.set(sx, 0.6, -0.12); g.add(post); }
  } else if (k === "chair-stool") {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.7, 8), mat(0xb8b0a0)); post.position.y = 0.36; g.add(post);
    const foot = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.02, 6, 16), mat(0xb8b0a0)); foot.rotation.x = Math.PI / 2; foot.position.y = 0.3; g.add(foot);
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.1, 14), mat(0x7a1e2a)); top.position.y = 0.76; g.add(top);
  } else if (k === "bar-counter") {
    // a bar counter: dark wood with a brass foot rail, a lit edge, bottles on the back side
    g.add(box(1.0, 1.1, 0.7, mat(0x3a2216)));
    const top = box(1.04, 0.06, 0.8, mat(0x6a4024)); top.position.y = 1.12; g.add(top);
    const rail = box(1.0, 0.05, 0.05, mat(0xb08a3a)); rail.position.set(0, 0.2, 0.4); g.add(rail);
    const glow = box(1.0, 0.03, 0.02, mat(0x000000, NEON.amber, 1.6)); glow.position.set(0, 1.08, 0.41); g.add(glow);
    for (let i = 0; i < 3; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 0.28, 8), mat(0x1a4a2a, [NEON.amber, NEON.cyan, NEON.magenta][i], 0.6)); b.position.set(-0.3 + i * 0.3, 1.29, -0.2); g.add(b); }
  } else if (k === "pool-table") {
    // one half of a pool table (two pieces side by side make the table): green felt, wood rails, pockets
    g.add(box(1.0, 0.7, 1.4, mat(0x4a2a18)));
    const felt = box(0.96, 0.04, 1.3, mat(0x1e6a3a, 0x07220f, 0.4)); felt.position.y = 0.72; g.add(felt);
    for (const z of [-0.62, 0.62]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 8), mat(0x050505)); p.position.set(0, 0.75, z); g.add(p); }
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), mat(0xf0e8d0)); ball.position.set(0.2, 0.79, 0.1); g.add(ball);
  } else if (k === "chess-table") {
    // a pedestal table with the board let into the top, a game always half played
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.36, 0.08, 10), mat(0x2a1810)); foot.position.y = 0.04; g.add(foot);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.62, 8), mat(0x4a2a18)); post.position.y = 0.38; g.add(post);
    const top = box(0.96, 0.08, 0.96, mat(0x5a2f1c)); top.position.y = 0.72; g.add(top);
    const pale = box(0.8, 0.02, 0.8, mat(0xc9a878)); pale.position.y = 0.77; g.add(pale);
    const dark = mat(0x6d4a30), ivory = mat(0xe8d3a4), ox = mat(0x8a2436);
    for (let i = 0; i < 16; i++) { const x = i % 4, z = i >> 2; if ((x + z) % 2) { const q = box(0.2, 0.022, 0.2, dark); q.position.set(-0.3 + x * 0.2, 0.771, -0.3 + z * 0.2); g.add(q); } }
    for (const [x, z, h, m] of [[-0.3, 0.3, 0.2, ivory], [-0.1, 0.3, 0.13, ivory], [0.1, 0.1, 0.13, ivory], [0.3, 0.3, 0.17, ivory], [-0.3, -0.3, 0.17, ox], [-0.1, -0.1, 0.13, ox], [0.1, -0.3, 0.2, ox], [0.3, -0.3, 0.13, ox]] as const) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.055, h, 7), m); p.position.set(x, 0.78 + h / 2, z); g.add(p); }
  } else if (k === "arcade-cabinet") {
    g.add(box(0.8, 1.8, 0.7, mat(0x1a1030)));
    const scr = box(0.6, 0.45, 0.04, mat(0x000000, NEON.cyan, 2.2)); scr.position.set(0, 1.35, 0.36); g.add(scr);
    const deck = box(0.7, 0.08, 0.3, mat(0x2a1a40)); deck.position.set(0, 0.95, 0.42); g.add(deck);
    const marquee = box(0.78, 0.18, 0.05, mat(0x000000, NEON.magenta, 2.4)); marquee.position.set(0, 1.72, 0.34); g.add(marquee);
  } else if (k.startsWith("bench") || k.startsWith("chair")) {
    g.add(k.startsWith("bench") ? benchModel() : armchairModel(o.x + o.y));
  } else if (k.startsWith("sofa")) {
    g.add(sofaModel(k.endsWith("south"), o.y >> 2));
  } else if (k.startsWith("cooler")) {
    g.add(box(0.5, 1.0, 0.5, mat(0x9fb6c4)));
    if (k === "cooler-pay") {
      // a public pay cooler: a coin box with a lit slot on the front
      const coin = box(0.36, 0.3, 0.12, mat(0x3a3020)); coin.position.set(0, 0.7, 0.3); g.add(coin);
      const slot = box(0.2, 0.04, 0.02, mat(0x000000, NEON.amber, 2.4)); slot.position.set(0, 0.78, 0.37); g.add(slot);
    }
    const jug = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.5, 10), mat(0x3aa8d8, 0x0a3a50, 0.6));
    jug.position.y = 1.25;
    g.add(jug);
  } else if (k.startsWith("bin")) {
    // a steel bin with a lit green rim, so it reads from above as "put trash here"
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.24, 0.7, 12), mat(0x5a6270)));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.29, 0.035, 6, 16), mat(0x0a2a12, 0x35ff6a, 1.4));
    rim.rotation.x = Math.PI / 2; rim.position.y = 0.71; g.add(rim);
  } else if (k === "lamp-dead" || k === "lamp-lit") {
    // a hall lamp: dark and cold when it needs a bulb, warm amber once fixed
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.08, 1.6, 8), mat(0x3a3f4a)); pole.position.y = 0.8; g.add(pole);
    const lit = k === "lamp-lit";
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), lit ? mat(0x553311, 0xffb347, 2.2) : mat(0x2a2a2e));
    bulb.position.y = 1.7; g.add(bulb);
  } else if (k.startsWith("hoist-")) {
    // ORIGINAL PAINT's service bay (user, Dec 19: "motorcycle bays that hoist the bikes up to be worked on"): two yellow
    // posts, a steel platform raised to chest height with someone's scooter on it, a red lamp while it is up; empty, the
    // platform sits low and a green lamp shows. A tool cart stands beside it.
    const up = k !== "hoist-empty";
    for (const sx of [-0.62, 0.62]) { const post = box(0.12, 1.9, 0.12, mat(0xe0b020)); post.position.set(sx, 0.95, -0.35); g.add(post); }
    const beam = box(1.36, 0.08, 0.12, mat(0xe0b020)); beam.position.set(0, 1.9, -0.35); g.add(beam);
    const plat = box(1.2, 0.08, 0.7, mat(0x6a7078)); plat.position.y = up ? 0.95 : 0.1; g.add(plat);
    for (const sx of [-0.62, 0.62]) { const arm = box(0.06, 0.06, 0.7, mat(0x4a5058)); arm.position.set(sx, plat.position.y, 0); g.add(arm); }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), up ? mat(0x300000, 0xff3030, 2.2) : mat(0x003010, 0x35ff6a, 1.8)); lamp.position.set(0.62, 1.98, -0.35); g.add(lamp);
    const cart = box(0.3, 0.5, 0.3, mat(0xb02a2a)); cart.position.set(0.95, 0.25, 0.1); g.add(cart);
    if (up) {
      const sc = scooterModel(k.slice(6).replace(/_/g, "|"));
      sc.traverse((o) => { const m = o as THREE.Mesh; if (m.material && (m.material as THREE.Material).blending === THREE.AdditiveBlending) m.visible = false; });
      sc.position.y = 1.0; sc.rotation.y = Math.PI / 2; g.add(sc);
    }
  } else if (k === "airfilter-clogged" || k === "airfilter-ok") {
    // a tower air filtration unit (user, Dec 19): a steel cabinet with an intake grille; clogged, the grille is caked
    // brown with soot and a red lamp burns; clean, the grille is pale and a green lamp shows
    const clog = k === "airfilter-clogged";
    const body = box(0.8, 1.5, 0.5, mat(0x7a8088)); body.position.y = 0.75; g.add(body);
    for (let i = 0; i < 6; i++) { const slat = box(0.62, 0.05, 0.04, mat(clog ? 0x4a3a28 : 0xd8dcd8)); slat.position.set(0, 0.45 + i * 0.14, 0.26); g.add(slat); }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), clog ? mat(0x300000, 0xff3030, 2.2) : mat(0x003010, 0x35ff6a, 1.8)); lamp.position.set(0.28, 1.38, 0.26); g.add(lamp);
    const duct = box(0.4, 0.5, 0.4, mat(0x5a6068)); duct.position.set(0, 1.75, 0); g.add(duct);
  } else if (k === "fusebox-blown" || k === "fusebox-ok") {
    // a gray fuse box on the wall: a hinged door, a row of fuses, a lamp (red and smoking when blown, green once fixed)
    const blown = k === "fusebox-blown";
    const cab = box(0.6, 0.8, 0.18, mat(0x6a7078)); cab.position.set(0, 1.2, -0.38); g.add(cab);
    for (let i = 0; i < 4; i++) { const f = box(0.08, 0.16, 0.05, blown && i === 1 ? mat(0x201010) : mat(0xc8b070, 0xffd27a, 0.3)); f.position.set(-0.2 + i * 0.13, 1.18, -0.28); g.add(f); }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), blown ? mat(0x300000, 0xff3030, 2.2) : mat(0x003010, 0x35ff6a, 1.8)); lamp.position.set(0.22, 1.5, -0.28); g.add(lamp);
    if (blown) { const scorch = box(0.3, 0.2, 0.02, mat(0x0a0806)); scorch.position.set(-0.05, 1.42, -0.285); g.add(scorch); }
  } else if (k === "liftpanel-dead" || k === "liftpanel-ok") {
    // an elevator call panel on a brass post: up and down buttons and a fault lamp (red when faulted, green once reset)
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 1.2, 8), mat(0x8a6a2a)); post.position.y = 0.6; g.add(post);
    const face = box(0.32, 0.42, 0.08, mat(0x1a1d22)); face.position.y = 1.3; g.add(face);
    for (const dy of [0.08, -0.08]) { const b = new THREE.Mesh(new THREE.CircleGeometry(0.05, 10), mat(0x000000, 0xffd27a, 0.9)); b.position.set(0, 1.3 + dy, 0.045); g.add(b); }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), k === "liftpanel-dead" ? mat(0x300000, 0xff3030, 2.2) : mat(0x003010, 0x35ff6a, 1.8));
    lamp.position.set(0, 1.56, 0.03); g.add(lamp);
  } else if (k === "svc-power") {
    // the power riser: a steel tray of thick cables running floor to ceiling, a warning stripe across it
    const tray = box(0.96, 3.4, 0.2, mat(0x3a4048)); tray.position.set(0, 1.7, -0.3); g.add(tray);
    for (let i = 0; i < 4; i++) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.4, 8), mat([0xc84a2a, 0x2a2e34, 0xd8a030, 0x2a5a9a][i])); c.position.set(-0.33 + i * 0.22, 1.7, -0.12); g.add(c); }
    const stripe = box(0.96, 0.14, 0.03, mat(0xf0c020, 0xf0c020, 0.35)); stripe.position.set(0, 1.35, 0); g.add(stripe);
  } else if (k === "svc-water") {
    // the water riser: a fat blue main and a red fire main, flanged, sweating
    for (const [x, r, c] of [[-0.2, 0.2, 0x2f6fb0], [0.27, 0.12, 0xb02a2a]] as const) {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 3.4, 12), mat(c)); pipe.position.set(x, 1.7, -0.15); g.add(pipe);
      for (const y of [0.7, 2.1]) { const fl = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.06, r + 0.06, 0.08, 12), mat(0x8a929a)); fl.position.set(x, y, -0.15); g.add(fl); }
    }
  } else if (k === "svc-panel-power" || k === "svc-panel-water") {
    // the riser's panel: gauges and a lever (power) or a brass valve wheel (water)
    const pw = k === "svc-panel-power";
    const cab = box(0.8, 1.3, 0.36, mat(pw ? 0x6a7078 : 0x3f6a72)); cab.position.y = 0.65; g.add(cab);
    for (const x of [-0.2, 0.2]) { const d = new THREE.Mesh(new THREE.CircleGeometry(0.12, 16), mat(0xf4ecd4, 0xffe2a0, 0.8)); d.position.set(x, 1.02, 0.19); g.add(d); const n = box(0.02, 0.1, 0.01, mat(0xb02020)); n.position.set(x, 1.05, 0.2); n.rotation.z = x * 3; g.add(n); }
    if (pw) { const lever = box(0.06, 0.34, 0.06, mat(0xc83020)); lever.position.set(0, 0.6, 0.24); lever.rotation.x = 0.4; g.add(lever); }
    else { const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.03, 6, 16), mat(0xc8963c)); wheel.position.set(0, 0.6, 0.24); g.add(wheel); }
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), mat(0x003010, 0x35ff6a, 1.8)); lamp.position.set(0, 1.36, 0); g.add(lamp);
  } else if (k === "hatch") {
    // an iron hatch standing open over a square hole, the ladder's rails coming up out of the dark
    const rim = box(1.7, 0.12, 1.7, mat(0x5a6068)); rim.position.y = 0.06; g.add(rim);
    const hole = box(1.3, 0.02, 1.3, new THREE.MeshBasicMaterial({ color: 0x000000 })); hole.position.y = 0.13; g.add(hole);
    const lid = box(1.5, 0.08, 1.5, mat(0x6a5038)); lid.position.set(0, 0.78, -0.86); lid.rotation.x = Math.PI / 2 - 0.2; g.add(lid);
    for (const x of [-0.3, 0.3]) { const r = box(0.07, 1.1, 0.07, mat(0xd8a030)); r.position.set(x, 0.55, -0.45); g.add(r); }
    const rung = box(0.6, 0.06, 0.06, mat(0xd8a030)); rung.position.set(0, 0.7, -0.45); g.add(rung);
  } else if (k === "ladder") {
    // a wall ladder up into a square of light
    for (const x of [-0.34, 0.34]) { const r = box(0.08, 3.3, 0.08, mat(0xd8a030)); r.position.set(x, 1.65, -0.3); g.add(r); }
    for (let i = 0; i < 8; i++) { const r = box(0.68, 0.07, 0.07, mat(0xe8b848)); r.position.set(0, 0.3 + i * 0.4, -0.3); g.add(r); }
    const glow = box(1.1, 0.04, 1.1, mat(0xffd28a, 0xffc070, 1.6)); glow.position.set(0, 3.3, -0.1); g.add(glow);
  } else if (k === "svc-shelf") {
    // a steel storeroom rack: boxes, paint tins, paper rolls
    for (const y of [0.3, 0.95, 1.6]) { const s = box(0.9, 0.04, 0.8, mat(0x7a8088)); s.position.y = y; g.add(s); }
    for (const x of [-0.43, 0.43]) for (const z of [-0.37, 0.37]) { const post = box(0.05, 1.9, 0.05, mat(0x5a6068)); post.position.set(x, 0.95, z); g.add(post); }
    [[-0.2, 0.52, 0xb08850], [0.22, 0.47, 0xd8d0c0], [-0.18, 1.14, 0xc84a2a], [0.2, 1.17, 0xb08850], [0, 1.8, 0x8a7048]].forEach(([x, y, c], i) => { const b = box(0.34, i === 1 || i === 2 ? 0.28 : 0.38, 0.5, mat(c)); b.position.set(x, y, 0); g.add(b); });
  } else if (k === "svc-mop") {
    const pail = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.16, 0.34, 12), mat(0xd8a030)); pail.position.y = 0.17; g.add(pail);
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.3, 6), mat(0xa07840)); stick.position.set(0.06, 0.8, -0.1); stick.rotation.x = -0.15; g.add(stick);
  } else if (k === "wall-clean" || k === "missing-free") {
    // a tag painted over: nothing left to see
  } else if (k.startsWith("wall-tag")) {
    // spray tags on the wall beside this tile: a magenta and cyan scrawl, a dropped spray can and a drip on the floor
    const tag = box(0.9, 0.7, 0.03, mat(0x2a0a20, NEON.magenta, 1.3)); tag.position.set(0, 1.1, -0.46); tag.rotation.z = 0.12; g.add(tag);
    const tag2 = box(0.6, 0.25, 0.03, mat(0x061a22, NEON.cyan, 1.2)); tag2.position.set(0.2, 0.7, -0.45); tag2.rotation.z = -0.2; g.add(tag2);
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.22, 8), mat(0x9aa4b0)); can.rotation.z = Math.PI / 2; can.position.set(-0.25, 0.06, 0.1); g.add(can);
    const drip = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.01, 10), mat(0x2a0a20, NEON.magenta, 0.5)); drip.position.set(0.1, 0.01, -0.3); g.add(drip);
    // the wall is east or west of the tile: swing the scrawl round to face it
    g.rotation.y = k.endsWith("-e") ? -Math.PI / 2 : Math.PI / 2;
  } else if (k === "pipe-leak" || k === "pipe-fixed") {
    // a burst service pipe out of the floor: a steel riser with a valve wheel; leaking, a cyan puddle spreads under it
    const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.9, 8), mat(0x6a737e)); pipe.position.y = 0.45; g.add(pipe);
    const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.4, 8), mat(0x6a737e)); elbow.rotation.z = Math.PI / 2; elbow.position.set(0.2, 0.9, 0); g.add(elbow);
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.025, 6, 12), mat(0xb03030)); wheel.position.set(0, 0.62, 0.1); g.add(wheel);
    if (k === "pipe-leak") {
      const puddle = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.01, 18), mat(0x0a3a4a, 0x16e6ff, 0.6)); puddle.position.y = 0.01; puddle.scale.z = 0.7; g.add(puddle);
      const spray = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.35, 6), mat(0x0a3a4a, 0x7fefff, 1.2)); spray.position.set(0.42, 0.9, 0); spray.rotation.z = -Math.PI / 2; g.add(spray);
    }
  } else if (k === "litter") {
    // a crumpled paper cup and a wrapper on the floor
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.07, 0.22, 8), mat(0xe8e2d0));
    cup.rotation.z = Math.PI / 2; cup.position.set(0.05, 0.08, 0); g.add(cup);
    const wrap = box(0.18, 0.03, 0.12, mat(0xd04a7a)); wrap.position.set(-0.12, 0.02, 0.08); wrap.rotation.y = 0.6; g.add(wrap);
  } else if (k.startsWith("directory")) {
    g.add(directoryModel());
  } else if (k === "table-low") {
    g.add(lowTableModel(o.x + o.y));
  } else if (k.startsWith("table")) {
    g.add(box(1.0, 0.4, 0.6, mat(0x7a5a3c)));
  } else if (k === "console-1950") {
    // a 1950s terminal station: a tall steel cabinet of spinning tape reels, rows of indicator lamps and dials, a slanted
    // operator desk with a keyboard and a small round green scope. Wider than its tile, like the big machines it copies.
    const cab = box(1.8, 2.1, 0.55, mat(0x5b6a6e)); cab.position.set(0, 1.05, -0.2);
    const desk = box(1.8, 0.75, 0.6, mat(0x46545a)); desk.position.set(0, 0.38, 0.25);
    const slope = box(1.7, 0.06, 0.45, mat(0x2a2f36)); slope.position.set(0, 0.8, 0.22); slope.rotation.x = -0.35;
    g.add(cab, desk, slope);
    for (const rx of [-0.5, 0.5]) { const reel = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.05, 16), mat(0x1a1d22, 0x9aa4b0, 0.2)); reel.rotation.x = Math.PI / 2; reel.position.set(rx, 1.6, 0.09); g.add(reel); }
    const lampColors = [0xff5f5f, 0xffd27a, 0x35ff6a, 0x16e6ff];
    for (let i = 0; i < 8; i++) { const l = box(0.07, 0.07, 0.03, mat(0x000000, lampColors[i % 4], 2)); l.position.set(-0.7 + i * 0.2, 1.15, 0.09); g.add(l); }
    const scope = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.04, 14), mat(0x000000, 0x35ff6a, 1.5)); scope.rotation.x = Math.PI / 2; scope.position.set(0.55, 0.92, 0.12); g.add(scope);
  } else if (k === "fax") {
    // an 80s fax machine on a little steel stand: a gray body, a paper roll slot, a lit keypad
    const stand = box(0.6, 0.7, 0.5, mat(0x3a3f46)); stand.position.y = 0.35;
    const fax = box(0.55, 0.2, 0.45, mat(0xc8c2b0)); fax.position.y = 0.8;
    const pad = box(0.18, 0.02, 0.14, mat(0x000000, 0x35ff6a, 1.2)); pad.position.set(0.15, 0.91, 0.1);
    const sheet = box(0.34, 0.02, 0.2, mat(0xf4f1e8, 0xf4f1e8, 0.15)); sheet.position.set(-0.05, 0.92, -0.12); sheet.rotation.x = 0.4;
    g.add(stand, fax, pad, sheet);
  } else if (k === "workbench") {
    // a steel-legged workbench with a butcher-block top, a vise and a pegboard of tools
    const top = box(2.0, 0.1, 0.9, mat(0xb07a3a)); top.position.y = 0.9; g.add(top);
    for (const [lx, lz] of [[-0.9, -0.38], [0.9, -0.38], [-0.9, 0.38], [0.9, 0.38]]) { const l = box(0.08, 0.86, 0.08, mat(0x3a3f46)); l.position.set(lx, 0.43, lz); g.add(l); }
    const shelf = box(1.9, 0.05, 0.8, mat(0x5a4a3a)); shelf.position.y = 0.25; g.add(shelf);
    const vise = box(0.22, 0.18, 0.2, mat(0x2a6a9a)); vise.position.set(0.75, 1.03, 0.3); g.add(vise);
    const peg = box(1.8, 0.8, 0.05, mat(0x8a7a5a)); peg.position.set(0, 1.45, -0.44); g.add(peg);
  } else if (k === "packer") {
    // a packing station: a table with a tape gun, stacked flat boxes and a roll of wrap
    const top = box(1.6, 0.08, 0.9, mat(0xc8c2b0)); top.position.y = 0.88; g.add(top);
    const base = box(1.5, 0.84, 0.8, mat(0x4a5058)); base.position.y = 0.42; g.add(base);
    const boxes = box(0.6, 0.3, 0.5, mat(0xc8a060)); boxes.position.set(-0.4, 1.07, 0); g.add(boxes);
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.7, 12), mat(0xdfe6ea)); roll.rotation.z = Math.PI / 2; roll.position.set(0.35, 1.04, -0.2); g.add(roll);
  } else if (k === "conveyor") {
    // a belt conveyor on steel legs, rollers at each end, a crate riding it
    const belt = box(2.4, 0.08, 0.7, mat(0x22262c)); belt.position.y = 0.82; g.add(belt);
    const frame = box(2.5, 0.12, 0.8, mat(0x5a6270)); frame.position.y = 0.74; g.add(frame);
    for (const lx of [-1.1, 1.1]) for (const lz of [-0.32, 0.32]) { const l = box(0.07, 0.7, 0.07, mat(0x3a3f46)); l.position.set(lx, 0.35, lz); g.add(l); }
    for (const rx of [-1.2, 1.2]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.72, 10), mat(0x9aa4b0)); r.rotation.x = Math.PI / 2; r.position.set(rx, 0.82, 0); g.add(r); }
    const crate = box(0.45, 0.35, 0.45, mat(0xa87a4a)); crate.position.set(0.3, 1.04, 0); g.add(crate);
  } else if (k === "drillpress") {
    // a floor drill press: a heavy base, a column, the head with its motor and a lit switch
    const foot = box(0.7, 0.12, 0.6, mat(0x2a2f36)); foot.position.y = 0.06; g.add(foot);
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.7, 10), mat(0x9aa4b0)); col.position.set(0, 0.95, -0.18); g.add(col);
    const table = box(0.45, 0.05, 0.45, mat(0x5a6270)); table.position.set(0, 0.8, 0.05); g.add(table);
    const head = box(0.4, 0.38, 0.55, mat(0xff9a1f)); head.position.set(0, 1.62, 0); g.add(head);
    const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.3, 12), mat(0x3a3f46)); motor.position.set(0, 1.95, -0.15); g.add(motor);
    const lamp = box(0.06, 0.04, 0.06, mat(0x000000, 0x35ff6a, 2)); lamp.position.set(0.18, 1.7, 0.28); g.add(lamp);
  } else if (k === "lathe") {
    // an industrial lathe: a long bed on two cabinets, the headstock, the chuck and tailstock, an orange guard
    const bed = box(2.6, 0.18, 0.5, mat(0x3a4048)); bed.position.y = 0.95; g.add(bed);
    for (const cx of [-0.95, 0.95]) { const c = box(0.6, 0.86, 0.6, mat(0x5a6270)); c.position.set(cx, 0.43, 0); g.add(c); }
    const hs = box(0.6, 0.55, 0.55, mat(0xe0702a)); hs.position.set(-1.0, 1.32, 0); g.add(hs);
    const chuck = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.17, 0.12, 14), mat(0x9aa4b0)); chuck.rotation.z = Math.PI / 2; chuck.position.set(-0.64, 1.25, 0); g.add(chuck);
    const ts = box(0.3, 0.32, 0.35, mat(0x4a5058)); ts.position.set(1.05, 1.2, 0); g.add(ts);
    const lamp = box(0.08, 0.05, 0.05, mat(0x000000, 0xff3b3b, 2)); lamp.position.set(-1.0, 1.62, 0.25); g.add(lamp);
  } else if (k === "copier") {
    // an 80s office copy machine: a beige cabinet on casters, the glass lid and control panel on top, output trays, paper
    const body = box(1.0, 0.95, 0.75, mat(0xd8d2c0)); body.position.y = 0.48;
    const lid = box(0.9, 0.06, 0.65, mat(0x3a3f46)); lid.position.y = 0.98;
    const panel = box(0.35, 0.08, 0.2, mat(0x2a2f36, 0x35ff6a, 0.9)); panel.position.set(0.25, 1.03, 0.22);
    const tray = box(0.4, 0.04, 0.5, mat(0x9aa0a8)); tray.position.set(-0.68, 0.7, 0);
    const paper = box(0.34, 0.06, 0.42, mat(0xf4f1e8, 0xf4f1e8, 0.15)); paper.position.set(-0.68, 0.75, 0);
    const base = box(1.02, 0.08, 0.77, mat(0x2a2f36)); base.position.y = 0.04;
    g.add(body, lid, panel, tray, paper, base);
  } else if (k.startsWith("desk")) {
    g.add(deskModel());
    // furniture carries the comms (user, Dec 18): every desk has an 80s desk phone (handset on its cradle, a glowing line
    // button) and a paper tray with a stack of paper
    const phone = box(0.28, 0.08, 0.22, mat(0x1d1f24)); phone.position.set(1.0, 0.95, -0.15);
    const handset = box(0.3, 0.05, 0.08, mat(0x2a2d33)); handset.position.set(1.0, 1.01, -0.2);
    const line = box(0.05, 0.02, 0.05, mat(0x000000, 0xff5f5f, 2)); line.position.set(1.08, 1.0, -0.05);
    const ptray = box(0.36, 0.06, 0.28, mat(0x6b5433)); ptray.position.set(0.35, 0.94, -0.2);
    const sheets = box(0.3, 0.05, 0.22, mat(0xf4f1e8, 0xf4f1e8, 0.12)); sheets.position.set(0.35, 0.99, -0.2);
    g.add(phone, handset, line, ptray, sheets);
    if (k.startsWith("desk-terminal")) {
      // an office desk with its terminal (user, Dec 18: "she has a desk at a terminal"): a beige 80s CRT, green screen, keyboard
      const crt = box(0.6, 0.5, 0.55, mat(k.endsWith("amber") ? 0x4a4640 : k.endsWith("cyan") ? 0x16181d : k.endsWith("atomic") ? 0x5f6b3a : k.endsWith("black") ? 0x0b0b0d : 0xcfc4a8));
      crt.position.set(-0.3, 1.2, -0.08);
      // each model has its own screen (data/terminals.ts): green BEIGE 80, amber AMBERLINE 2, cyan KESTREL 9
      const phos = k.endsWith("amber") ? 0xffb347 : k.endsWith("cyan") ? 0x5ff2ff : k.endsWith("atomic") ? 0x9dff57 : k.endsWith("black") ? 0xff4040 : 0x35ff6a;
      const scr = box(0.46, 0.34, 0.02, mat(0x000000, phos, 1.6));
      scr.position.set(-0.3, 1.22, 0.2);
      const keys = box(0.6, 0.05, 0.2, mat(0xbdb29a));
      keys.position.set(-0.3, 0.95, 0.26);
      g.add(crt, scr, keys);
    }
  } else if (k.startsWith("fire-door")) {
    g.add(box(0.2, 2.4, 1.4, mat(0x7a1a1a)));
    const bar = box(0.08, 0.1, 1.0, mat(0x000000, NEON.amber, 1.2));
    bar.position.set(0.12, 1.1, 0);
    g.add(bar);
  } else if (k.startsWith("exit-sign")) {
    const sign = box(0.7, 0.25, 0.06, mat(0x000000, 0x35ff6a, 3));
    sign.position.y = 2.6;
    g.add(sign);
  } else if (k === "office-wall-h" || k === "office-wall-v") {
    // a glass office partition (user, Dec 18: "the wooden walls are very thick, use glass instead"): a full-height clear
    // pane, a slim dark base and head rail, nothing wooden or solid to read as a thick wall
    const v = k === "office-wall-v";
    const gm = new THREE.MeshStandardMaterial({ color: 0xbfe4f2, emissive: 0x16303a, transparent: true, opacity: 0.28, depthWrite: false });
    const glass = box(v ? 0.04 : 1.0, 2.4, v ? 1.0 : 0.04, gm); glass.position.y = 1.25; g.add(glass);
    const base = box(v ? 0.06 : 1.0, 0.1, v ? 1.0 : 0.06, mat(0x2a2f36)); base.position.y = 0.05; g.add(base);
    const rail = box(v ? 0.06 : 1.0, 0.05, v ? 1.0 : 0.06, mat(0x2a2f36, 0x16e6ff, 0.25)); rail.position.y = 2.47; g.add(rail);
  } else if (k.startsWith("glass") || k.startsWith("slidedoor")) {
    // a sliding glass panel with a thin neon edge; it glides along the wall when it opens (see the loop)
    const m = new THREE.MeshBasicMaterial({ color: 0xcfe4e6, transparent: true, opacity: 0.12, depthWrite: false });
    const v = k === "slidedoor-v";
    const panel = new THREE.Group();
    panel.add(box(v ? 0.08 : 1.0, 2.6, v ? 1.0 : 0.08, m));
    const frame = mat(0x8a7250);
    for (const s of [-1, 1]) { const edge = box(v ? 0.09 : 0.06, 2.6, v ? 0.06 : 0.09, frame); edge.position[v ? "z" : "x"] = s * 0.47; panel.add(edge); }
    for (const y of [0.08, 2.56]) { const rail = box(v ? 0.09 : 1, 0.12, v ? 1 : 0.09, frame); rail.position.y = y; panel.add(rail); }
    const bar = box(v ? 0.16 : 0.05, 0.5, v ? 0.05 : 0.16, mat(0xc8a868)); bar.position[v ? "z" : "x"] = 0.32; bar.position.y = 1.15; panel.add(bar);
    g.add(panel);
    g.userData.slide = { axis: v ? "z" : "x", panel };
  } else {
    g.add(box(0.8, 0.8, 0.8, mat(0x444444)));
  }
  // wall machines (cash machine, vending machine, payphone) face away from the wall, into the room
  // walkway-wall machines face into the room; machines on the elevator banks face out to the ring walkway
  if (/^(atm|vending|payphone)/.test(k)) {
    const coreSide = o.x > 81 && o.x < 149;
    g.rotation.y = coreSide ? (o.x < 109 ? -Math.PI / 2 : Math.PI / 2) : o.x < 109 ? Math.PI / 2 : -Math.PI / 2;
    // an explicit facing in the sprite name wins (machines placed inside a room, e.g. the clinic waiting room)
    const f = /-(n|s|e|w)$/.exec(k)?.[1];
    if (f) g.rotation.y = f === "s" ? 0 : f === "n" ? Math.PI : f === "e" ? Math.PI / 2 : -Math.PI / 2;
  }
  if (k.startsWith("curtain")) {
    // a privacy curtain on a ceiling rail: pale cloth, a thin rail glowing on top
    const along = k.endsWith("-v");
    const cloth = box(along ? 0.06 : 1, 2.0, along ? 1 : 0.06, mat(0xcfe6e8, 0x0a2a2c, 0.25));
    cloth.position.y = 1.15;
    g.add(cloth);
    const rail = box(along ? 0.08 : 1, 0.05, along ? 1 : 0.08, mat(0x0a2a30, NEON.cyan, 1.2));
    rail.position.y = 2.2;
    g.add(rail);
  }
  // wall benches stand with their backs to the walkway wall, the long side running along it
  if (k === "bench-west") g.rotation.y = Math.PI / 2;
  if (k === "bench-east") g.rotation.y = -Math.PI / 2;
  const westLift = k.startsWith("elevator-w-");
  if (westLift) g.rotation.y = Math.PI / 2;
  // the core's two banks face each other across the lift lobby: north-bank doors face south and sit on the
  // south face of the front wall; south-bank doors face north and sit on its north face
  // the banks stand west and east of a north-south aisle: west doors face east, east doors face west
  const westBank = /^elevator-e\d/.test(k);
  const eastBank = /^elevator-s\d/.test(k);
  const svcBack = k === "service-elevator";
  if (svcBack) g.rotation.y = Math.PI;
  if (westBank) g.rotation.y = Math.PI / 2;
  if (eastBank) g.rotation.y = -Math.PI / 2;
  if (westBank || eastBank || svcBack) g.scale.x = 1.5;
  g.position.set(o.x + (westLift ? 0.15 : westBank ? 1.15 : eastBank ? -0.15 : 0.5), 0, o.y + (svcBack ? -0.15 : 0.5));
  g.userData.spriteKey = k;
  return g;
}

export type Rig = { group: THREE.Group; torso: THREE.Object3D; head: THREE.Object3D; legL: THREE.Object3D; legR: THREE.Object3D; kneeL: THREE.Object3D; kneeR: THREE.Object3D; armL: THREE.Object3D; armR: THREE.Object3D; elbowL: THREE.Object3D; elbowR: THREE.Object3D; target: THREE.Vector3; phase: number; glb?: { mixer: THREE.AnimationMixer; actions: Record<string, THREE.AnimationAction>; cur: string; armL?: THREE.Object3D; armR?: THREE.Object3D } };

export type { Look } from "../data/wardrobe";

// 1983 Tokyo office swag: big boxy double-breasted suits in olive, tan and gray, pale shirts, striped ties with a pin
let rugLayer = 0;
export const LOOKS: Record<string, Look> = {
  // the hero is a poor worker: one cheap, worn gray suit, a dingy shirt, a dull plain tie, an old briefcase
  boy: { suit: 0x2c3c68, shirt: 0xeaf0f8, hair: 0x2a2220, skin: 0xe0ae88, tie: 0xc02c3c, pants: 0x25304f, shoe: 0x3a2216, hairStyle: "slick", briefcase: false },
  girl: { suit: 0x303a70, shirt: 0xf4eee0, hair: 0x3a2228, skin: 0xe2b394, hairStyle: "bob", skirt: true, purse: false, wide: 1.0 },
  // made, not born: pale cool skin, a dark plain suit, a single cyan line at the throat
  // made, not born, and dressed casual: a charcoal long-sleeve top, dark jeans, pale sneakers
  replicant: { suit: 0x262e3a, shirt: 0x262e3a, noJacket: true, noTie: true, pants: 0x1c2638, shoe: 0xc8ccd2, hair: 0x0e1216, skin: 0xc6ced4, hairStyle: "crop" },
  receptionist: { suit: 0x1a5d63, shirt: 0xf0f0f0, hair: 0x2a1a12, skin: 0xdcae8c, tie: 0xff7a59, hairStyle: "bob", skirt: true },
  collector: { suit: 0x16161e, shirt: 0xd8d8d8, hair: 0x1c1c22, skin: 0xb8876a, hairStyle: "slick" },
  security: { suit: 0x1c2a4f, shirt: 0x3b4b78, hair: 0x101010, skin: 0xc79a76, hairStyle: "crop", armor: true },
  builder: { vest: 0xf4e04a, pants: 0x4a4450, suit: 0xc8641e, shirt: 0xe8d9a0, hair: 0x2a1a12, skin: 0xc79a76, hairStyle: "crop", cap: 0xf0b020 },
  engineer: { suit: 0x2e3a48, shirt: 0x7ad0e0, hair: 0x1a1a22, skin: 0xd5a585, hairStyle: "bob" },
  // rumpled gray suit, loosened magenta tie: the man who quit and kept the suit
  dancer: { suit: 0x5a5d63, shirt: 0xe6e0d0, hair: 0x14110f, skin: 0xd9a882, tie: 0xc24a8a, hairStyle: "slick" },
  visitor: { suit: 0x6e6858, shirt: 0xc9d2b8, hair: 0x2b2018, skin: 0xd5a585, tie: 0x6a3a3a, stripe: 0xd8d0a0, hairStyle: "slick" },
  // who is who (user, Dec 17; data/role-looks.ts): each role its own uniform and silhouette
  banker: { suit: 0x14203a, shirt: 0xf2f2ee, hair: 0x15110e, skin: 0xd5a585, tie: 0xc9a24a, hairStyle: "slick", briefcase: true },
  realtor: { suit: 0x2a2a30, shirt: 0xf0d6dc, hair: 0x1a1210, skin: 0xdcae8c, tie: 0xd02a8a, hairStyle: "bob" },
  medic: { coat: true, suit: 0xf2f2f0, shirt: 0x8ac8d0, hair: 0x221a14, skin: 0xd9a882, noTie: true, pants: 0x8ac8d0, shoe: 0xeeeeee, hairStyle: "crop" },
  crew: { vest: 0xd8e04a, suit: 0x2f7f84, shirt: 0xd8e04a, hair: 0x1a1410, skin: 0xc79a76, noTie: true, pants: 0x2f6f73, cap: 0xf2f2f2, hairStyle: "crop" },
  shopkeeper: { suit: 0x6a4a32, shirt: 0xe6d6b0, hair: 0x2a1c14, skin: 0xd5a585, noJacket: true, noTie: true, pants: 0x3a2a20, hairStyle: "bob" },
  officeBoss: { suit: 0x3a3e46, shirt: 0xe8e8f0, hair: 0x9a9a9a, skin: 0xd9a882, tie: 0x2a4a8a, stripe: 0xc9a24a, hairStyle: "slick", briefcase: true },
  refugee: { suit: 0x6a5a40, shirt: 0x7a6a4a, hair: 0x2a2016, skin: 0xb8876a, noJacket: true, noTie: true, pants: 0x4a4030, shoe: 0x3a3028, cap: 0x5a4a3a, hairStyle: "long" },
  thief: { suit: 0x18181c, shirt: 0x1e1e24, hair: 0x0c0c0c, skin: 0xc79a76, noJacket: true, noTie: true, pants: 0x16161a, shoe: 0x101012, cap: 0x101014, hairStyle: "crop" },
  // the yakuza in the tower, run by Pablo's half brother: black suits, white open shirts, a red pocket square
  // outsiders at the B1 dock (user, Dec 17): road-worn work jackets and boots; some came out with a tail
  outsider: { coat: true, suit: 0x5a4e3c, shirt: 0xb8a888, hair: 0x2a2018, skin: 0xc89a78, noTie: true, pants: 0x3a3a34, shoe: 0x2a2420, hairStyle: "crop" },
  outsiderTail: { suit: 0x4a5a48, shirt: 0xc8b898, hair: 0x3a2a1c, skin: 0xc0906e, noTie: true, pants: 0x3a3a34, shoe: 0x2a2420, hairStyle: "long", tail: 0x6a4a30 },
  yakuza: { suit: 0x0a0a0c, shirt: 0xf4f4f4, hair: 0x0a0a0a, skin: 0xd5a585, noTie: true, pocket: 0xc0101a, hairStyle: "slick" },
};

function part(geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

/** A human-proportioned low-poly office worker: rounded torso, bending knees and elbows, draped jacket, loose trousers, hair with volume. */
// The real rigged salaryman model (CC0-safe, from the Godot client). Shapes remain the fallback and stand in for characters with no asset yet.
const AVATAR_URL = "/salaryman-sim/salaryman-adult.glb";
let avatarP: Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] } | null> | null = null;
function loadAvatar() {
  avatarP ??= new Promise((res) => new GLTFLoader().load(AVATAR_URL, (g) => res(g), undefined, () => res(null)));
  return avatarP;
}
const WORKER_COLORS: Record<string, number> = { "Charcoal navy 1980s suit": 0x4c4f55, "Warm ivory shirt": 0xd8d4c4, "Muted burgundy tie": 0x3a4058, "Polished black leather shoes": 0x25272a };
const USE_HERO_MODEL = false;
function attachAvatar(r: Rig) {
  void loadAvatar().then((g) => {
    if (!g) return;
    const root = cloneSkinned(g.scene) as THREE.Group;
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = (m.material as THREE.MeshStandardMaterial).clone();
      const c = WORKER_COLORS[mat.name];
      if (c !== undefined) mat.color.setHex(c);
      mat.emissive = mat.color.clone();
      mat.emissiveIntensity = 0.5;
      m.material = mat;
    });
    const box = new THREE.Box3().setFromObject(root);
    const sc = 1.85 / Math.max(0.01, box.max.y - box.min.y);
    root.scale.setScalar(sc);
    root.position.y = -box.min.y * sc;
    r.group.children.forEach((c) => { if (!((c as THREE.Mesh).material as THREE.Material | undefined)?.type?.includes("Basic")) c.visible = false; });
    r.group.add(root);
    const mixer = new THREE.AnimationMixer(root);
    const actions: Record<string, THREE.AnimationAction> = {};
    for (const c of g.animations) actions[c.name] = mixer.clipAction(c);
    actions.idle?.play();
    r.glb = { mixer, actions, cur: "idle", armL: root.getObjectByName("arm-left") ?? undefined, armR: root.getObjectByName("arm-right") ?? undefined };
  });
}

/** A dog or a cat (data/pets.ts), low-poly and facing +z like the bodies: a body, a head with ears and a snout, four
 *  legs and a tail; legs and tail are kept in userData so they can trot and wag. */
export function petModel(species: "dog" | "cat", color: number, size: number): THREE.Group {
  const g = new THREE.Group(), c = mat(color), d = mat(new THREE.Color(color).multiplyScalar(0.55).getHex()), nose = mat(0x161214);
  const k = size, cat = species === "cat";
  const L = cat ? 0.42 : 0.55, H = cat ? 0.2 : 0.26, W = cat ? 0.16 : 0.22, leg = cat ? 0.16 : 0.22;
  const body = box(W * k, H * k, L * k, c); body.position.y = (leg + H / 2) * k; g.add(body);
  const head = box(W * 1.05 * k, H * 0.95 * k, (cat ? 0.17 : 0.2) * k, c); head.position.set(0, (leg + H * 1.05) * k, (L / 2 + 0.06) * k); g.add(head);
  if (!cat) { const sn = box(W * 0.5 * k, H * 0.45 * k, 0.12 * k, d); sn.position.set(0, (leg + H * 0.85) * k, (L / 2 + 0.2) * k); g.add(sn); }
  const tip = box(0.04 * k, 0.04 * k, 0.03 * k, nose); tip.position.set(0, (leg + H * (cat ? 1.0 : 0.95)) * k, (L / 2 + (cat ? 0.15 : 0.26)) * k); g.add(tip);
  for (const sx of [-1, 1]) {
    const ear = box(0.06 * k, (cat ? 0.1 : 0.09) * k, 0.04 * k, cat ? c : d);
    ear.position.set(sx * W * 0.32 * k, (leg + H * 1.55) * k, (L / 2 + 0.03) * k); if (cat) ear.rotation.z = sx * 0.2; g.add(ear);
  }
  const legs: THREE.Object3D[] = [];
  for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
    const pivot = new THREE.Group(); pivot.position.set(sx * W * 0.32 * k, leg * k, sz * L * 0.38 * k);
    const m = box(0.06 * k, leg * k, 0.06 * k, d); m.position.y = -leg * k / 2; pivot.add(m); g.add(pivot); legs.push(pivot);
  }
  const tail = new THREE.Group(); tail.position.set(0, (leg + H * 0.8) * k, -L / 2 * k);
  const tm = box(0.045 * k, 0.045 * k, (cat ? 0.32 : 0.2) * k, c); tm.position.z = -(cat ? 0.16 : 0.1) * k; tail.add(tm);
  tail.rotation.x = cat ? -0.9 : -0.6; g.add(tail);
  g.userData.legs = legs; g.userData.petTail = tail;
  return g;
}

/** A HUSTLE agent at its desk (user, Dec 22: AI agents running businesses): not a person but a small hovering machine, a
 *  glowing core with one lit eye inside a slow ring, colored by its model. Kind "agent-<hex color>". */
export function agentModel(color: number): THREE.Group {
  const g = new THREE.Group(), shell = mat(0x20242c), lit = mat(color, color, 2.4);
  const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.2, 0), shell); core.position.y = 0.95; g.add(core);
  const eye = box(0.2, 0.07, 0.06, lit); eye.position.set(0, 0.97, 0.15); g.add(eye);
  const halo = new THREE.Group(); halo.position.y = 0.95;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.33, 0.025, 6, 24), lit); ring.rotation.x = Math.PI / 2.4; halo.add(ring); g.add(halo);
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.05, 12), shell); pad.position.y = 0.03; g.add(pad);
  g.userData.legs = []; g.userData.petTail = halo; g.userData.agent = true;
  return g;
}
const agentKindColor = (kind: string): number | null => { const m = /^agent-([0-9a-f]{6})$/.exec(kind); return m ? parseInt(m[1], 16) : null; };

export function buildPerson(look: Look): Rig {
  personPaint = true;
  try { return buildBody(look); } finally { personPaint = false; }
}
function buildBody(look: Look): Rig {
  const g = new THREE.Group();
  const suitC = look.suit;
  const hairStyle = look.hairStyle;
  const suit = look.noJacket ? mat(look.shirt) : mat(suitC);
  const lapel = look.noJacket ? mat(look.shirt) : mat(new THREE.Color(suitC).lerp(new THREE.Color(0xffffff), 0.14).getHex());
  const shoeM = mat(look.shoe ?? 0x0c0d12);
  const skin = mat(look.skin);
  // hair is never pure black: it takes the light, with a sheen on the crown, so a head from above reads as hair
  const hairC = new THREE.Color(look.hair).lerp(new THREE.Color(0x6a4a3a), 0.14);
  const hairM = mat(hairC.getHex()), sheenM = mat(hairC.clone().lerp(new THREE.Color(0xffe2c0), 0.1).getHex());
  const dark = mat(0x0c0d12);
  const gold = mat(0x4a4a52); // plain plastic buttons, nothing flashy
  const shirtM = mat(look.shirt);
  const w = look.wide ?? 1;
  const mk = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D) => part(geo, m, x, y, z, parent);
  const pivot = (parent: THREE.Object3D, x: number, y: number, z = 0) => {
    const p = new THREE.Group();
    p.position.set(x, y, z);
    parent.add(p);
    return p;
  };

  // ---- torso (twists while walking, sits on the hips) ----
  const torso = pivot(g, 0, 1.02);
  const prof = [[0.185, -0.04], [0.18, 0.05], [0.172, 0.18], [0.2, 0.32], [0.235, 0.44], [0.228, 0.52], [0.15, 0.6], [0.075, 0.65], [0.055, 0.68]].map(([r, y]) => new THREE.Vector2(r * w, y));
  const body = mk(new THREE.LatheGeometry(prof, 28), suit, 0, 0, 0, torso);
  body.scale.z = 0.66;
  if (!look.noJacket) {
    // the jacket hangs past the waist and flares a little (to the knee for a long coat), open over the trousers in front
    const len = look.coat ? 0.56 : 0.24;
    const hem = mk(new THREE.CylinderGeometry(0.186 * w, (look.coat ? 0.265 : 0.225) * w, len, 24, 1, true, 0.22, Math.PI * 2 - 0.44), suit, 0, 0.02 - len / 2, 0, torso);
    hem.scale.z = 0.72; (hem.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  } else if (!look.skirt) mk(new THREE.CylinderGeometry(0.187 * w, 0.187 * w, 0.045, 20), mat(0x3a2416), 0, -0.03, 0, torso).scale.z = 0.67; // a belt
  if (look.apron !== undefined) {
    const ap = mat(look.apron);
    mk(new THREE.CylinderGeometry(0.205 * w, 0.235 * w, 0.5, 16, 1, true, -1.1, 2.2), ap, 0, -0.06, 0.012, torso).scale.z = 0.74;
    mk(new THREE.BoxGeometry(0.2, 0.24, 0.02), ap, 0, 0.3, 0.15, torso);
    ap.side = THREE.DoubleSide;
  }
  if (look.vest !== undefined) for (const y of [0.16, 0.34]) mk(new THREE.CylinderGeometry(0.215 * w, 0.2 * w, 0.05, 20), mat(look.vest, look.vest, 0.35), 0, y, 0, torso).scale.z = 0.7;
  if (look.scarf !== undefined) { const sc = mk(new THREE.TorusGeometry(0.095, 0.038, 8, 16), mat(look.scarf), 0, 0.64, 0.01, torso); sc.rotation.x = Math.PI / 2; mk(new THREE.BoxGeometry(0.06, 0.24, 0.03), mat(look.scarf), 0.06, 0.5, 0.165, torso); }
  // rounded padded shoulders that slope into the arms
  // no shoulder pads: the jacket line runs straight from the collar into the sleeves
  // shirt V, collar, lapels, buttons, striped tie with a pin
  // slim, flat lapels close to the chest; a casual top (no jacket) gets a plain crew neck instead
  if (!look.noJacket) {
    const v = mk(new THREE.CylinderGeometry(0.105, 0.0, 0.42, 3), shirtM, 0, 0.43, 0.138, torso);
    v.rotation.y = Math.PI;
    v.scale.z = 0.4;
    for (const sx of [-1, 1]) {
      mk(new THREE.BoxGeometry(0.07, 0.045, 0.07), shirtM, sx * 0.05, 0.64, 0.07, torso);
      const l = mk(new THREE.BoxGeometry(0.055, 0.36, 0.014), lapel, sx * 0.095, 0.44, 0.15, torso);
      l.rotation.z = sx * -0.16;
      if (sx > 0) mk(new THREE.CylinderGeometry(0.014, 0.014, 0.012, 10), gold, 0.0, 0.2, 0.128, torso).rotation.x = Math.PI / 2;
    }
  }
  if (look.tie && !look.noTie) {
    const tieB = mk(new THREE.BoxGeometry(0.06, 0.38, 0.03), mat(look.tie), 0.01, 0.38, 0.17, torso);
    tieB.rotation.z = 0.12; // loosened, hanging crooked
    if (look.stripe) {
      for (const sy of [0.46, 0.38, 0.3, 0.22]) mk(new THREE.BoxGeometry(0.058, 0.02, 0.028), mat(look.stripe), 0.01 - (0.46 - sy) * 0.12, sy, 0.175, torso).rotation.z = 0.5;
    }
  }
  if (look.pocket) mk(new THREE.BoxGeometry(0.07, 0.045, 0.02), mat(look.pocket), 0.13, 0.44, 0.15, torso);

  // ---- neck, head with a jaw, ears, face, hair ----
  mk(new THREE.CylinderGeometry(0.055, 0.065, 0.14, 8), skin, 0, 0.7, 0, torso);
  const head = pivot(torso, 0, 0.88);
  head.scale.setScalar(1.06); // a head big enough that a face reads from the overhead view, like a good pixel sprite
  const skull = mk(new THREE.SphereGeometry(0.135, 18, 14), skin, 0, 0, 0, head);
  skull.scale.set(0.92, 1.14, 1);
  mk(new THREE.SphereGeometry(0.095, 12, 10), skin, 0, -0.07, 0.035, head).scale.set(0.9, 0.9, 0.95); // jaw and chin
  const faceSkin = new THREE.MeshStandardMaterial({ color: new THREE.Color(look.skin).multiplyScalar(0.85) });
  for (const sx of [-1, 1]) {
    // friendly eyes: a white with a small dark iris (no black slits), thin relaxed brows set a little higher
    mk(new THREE.BoxGeometry(0.036, 0.017, 0.012), mat(0xf2ece0), sx * 0.05, 0.015, 0.124, head);
    mk(new THREE.BoxGeometry(0.014, 0.016, 0.01), dark, sx * 0.05, 0.015, 0.131, head);
    mk(new THREE.BoxGeometry(0.05, 0.008, 0.016), hairM, sx * 0.05, 0.052, 0.126, head).rotation.z = -sx * 0.05;
    mk(new THREE.SphereGeometry(0.03, 8, 6), skin, sx * 0.128, -0.005, 0, head).scale.set(0.5, 1, 0.8);
  }
  mk(new THREE.BoxGeometry(0.024, 0.05, 0.035), faceSkin, 0, -0.03, 0.133, head);
  // lips in a soft rose, a touch wider, corners slightly up: a neutral, approachable face
  const lip = mat(new THREE.Color(look.skin).lerp(new THREE.Color(0xb05a58), 0.55).getHex());
  mk(new THREE.BoxGeometry(0.044, 0.009, 0.016), lip, 0, -0.078, 0.122, head);
  for (const sx of [-1, 1]) mk(new THREE.BoxGeometry(0.008, 0.006, 0.014), lip, sx * 0.024, -0.074, 0.121, head);
  if (hairStyle !== "bald") {
    // hair sits back off the forehead so the face shows from above, with a sheen where the light catches the crown
    mk(new THREE.SphereGeometry(0.147, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.1), hairM, 0, 0.05, -0.046, head);
    if (!look.cap) mk(new THREE.SphereGeometry(0.075, 12, 8), sheenM, -0.045, 0.128, -0.02, head).scale.set(1.15, 0.42, 0.75);
  } else for (const sx of [-1, 1]) mk(new THREE.BoxGeometry(0.02, 0.06, 0.1), hairM, sx * 0.122, 0.0, -0.05, head);
  if (hairStyle === "bun") mk(new THREE.SphereGeometry(0.068, 10, 8), hairM, 0, 0.1, -0.15, head);
  if (look.glasses) for (const sx of [-1, 1]) mk(new THREE.TorusGeometry(0.028, 0.006, 6, 12), dark, sx * 0.05, 0.012, 0.136, head);
  if (hairStyle === "slick") {
    // a professional office cut: full on top but tidy, a clean side part swept to one side, tapered sides; nothing
    // sticks up past the crown, so from above it reads as one smooth cap of hair
    mk(new THREE.SphereGeometry(0.15, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2.3), hairM, 0, 0.058, -0.03, head).scale.set(1, 0.75, 0.96);
    mk(new THREE.SphereGeometry(0.07, 10, 8), hairM, 0.03, 0.125, 0.04, head).scale.set(1.6, 0.3, 0.7);
    for (const sx of [-1, 1]) mk(new THREE.BoxGeometry(0.022, 0.07, 0.06), hairM, sx * 0.124, -0.01, 0.02, head);
  } else if (hairStyle === "bob") {
    const bob = mk(new THREE.SphereGeometry(0.165, 14, 10), hairM, 0, -0.01, -0.035, head);
    bob.scale.set(1.05, 1.0, 1.0);
    mk(new THREE.SphereGeometry(0.12, 10, 8), hairM, 0, 0.12, 0.05, head).scale.set(1.2, 0.45, 0.8);
  } else if (hairStyle === "long") {
    mk(new THREE.CylinderGeometry(0.15, 0.1, 0.55, 10), hairM, 0, -0.26, -0.1, head).scale.z = 0.55;
  }
  if (look.armor) {
    // security (user, Dec 23: "they're armored and have guns"): a plate carrier over the shirt with pouches and shoulder
    // straps, a rounded helmet with a raised visor, and a sidearm on the hip
    const plate = mat(0x39434f, 0x39434f, 0.15), web = mat(0x20262e, 0x20262e, 0.12), shell = mat(0x2c3a52, 0x3a4c6c, 0.25), visor = mat(0x6fd0dc, 0x6fd0dc, 0.5);
    for (const z of [0.15, -0.15]) mk(new THREE.BoxGeometry(0.33 * w, 0.36, 0.055), plate, 0, 0.33, z, torso);
    for (const x of [-0.11, 0.11]) mk(new THREE.BoxGeometry(0.065, 0.04, 0.33), plate, x * w, 0.54, 0, torso);
    for (const x of [-0.1, 0, 0.1]) mk(new THREE.BoxGeometry(0.075, 0.1, 0.045), web, x * w, 0.22, 0.195, torso);
    mk(new THREE.BoxGeometry(0.17, 0.04, 0.012), mat(0xe8e2cc, 0xe8e2cc, 0.5), 0, 0.44, 0.182, torso);
    mk(new THREE.BoxGeometry(0.05, 0.16, 0.09), web, 0.24 * w, -0.06, 0.02, torso);
    const hm = mk(new THREE.SphereGeometry(0.178, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.56), shell, 0, 0.055, -0.012, head); hm.scale.set(1, 1.02, 1.08);
    mk(new THREE.BoxGeometry(0.22, 0.045, 0.03), visor, 0, 0.12, 0.165, head);
  }
  if (look.cap) {
    mk(new THREE.CylinderGeometry(0.145, 0.155, 0.08, 14), mat(look.cap), 0, 0.12, 0, head);
    mk(new THREE.BoxGeometry(0.18, 0.018, 0.09), mat(look.cap), 0, 0.09, 0.15, head);
  }

  // ---- arms: shoulder and elbow joints, sleeves, cuffs, hands ----
  const sleeveU = new THREE.CylinderGeometry(0.066, 0.054, 0.3, 16);
  const sleeveL = new THREE.CylinderGeometry(0.053, 0.046, 0.29, 16);
  const mkArm = (sx: number) => {
    // shoulders sit in the jacket, not out past it: arms hang close to the body
    const shoulder = pivot(torso, sx * 0.255 * w, 0.52 - (sx < 0 ? 0.02 : 0));
    mk(new THREE.SphereGeometry(0.072, 12, 8), suit, -sx * 0.012, -0.012, 0, shoulder).scale.set(1, 0.9, 0.95); // a rounded shoulder, not a gap
    mk(sleeveU, suit, 0, -0.15, 0, shoulder);
    const elbow = pivot(shoulder, 0, -0.3);
    mk(new THREE.SphereGeometry(0.05, 8, 6), suit, 0, 0, 0, elbow);
    mk(sleeveL, suit, 0, -0.145, 0, elbow);
    mk(new THREE.CylinderGeometry(0.044, 0.044, 0.03, 10), shirtM, 0, -0.29, 0, elbow); // shirt cuff
    mk(new THREE.SphereGeometry(0.054, 10, 8), skin, 0, -0.345, 0.01, elbow).scale.set(0.85, 1.25, 0.7);
    return { shoulder, elbow };
  };
  const aL = mkArm(-1);
  const aR = mkArm(1);
  aL.shoulder.rotation.z = 0.05; // arms hang close to the body, not out like a scarecrow
  aR.shoulder.rotation.z = -0.05;
  if (look.tail !== undefined) {
    // a tail from the base of the spine: tapering segments curving down and back, with a lift at the tip; it sways
    const tail = new THREE.Group();
    tail.position.set(0, 0.92, -0.14);
    g.add(tail);
    let parent: THREE.Object3D = tail;
    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Group();
      seg.position.set(0, i ? -0.13 : 0, 0);
      seg.rotation.x = i === 0 ? 1.2 : i < 4 ? -0.2 : 0.45;
      parent.add(seg);
      mk(new THREE.CylinderGeometry(0.045 - i * 0.006, 0.05 - i * 0.006, 0.14, 8), mat(look.tail), 0, -0.065, 0, seg);
      parent = seg;
    }
    g.userData.tail = tail;
  }
  if (look.briefcase) {
    const bag = new THREE.Group();
    bag.position.set(0, -0.36, 0);
    mk(new THREE.BoxGeometry(0.08, 0.28, 0.38), mat(0x5a3418), 0, -0.14, 0, bag);
    mk(new THREE.BoxGeometry(0.03, 0.05, 0.12), mat(0xffb347), 0, -0.02, 0, bag);
    aR.elbow.add(bag);
  }
  if (look.purse) {
    // a small purse held at the hip on a strap
    const bag = new THREE.Group();
    bag.position.set(0, -0.3, 0.02);
    mk(new THREE.BoxGeometry(0.1, 0.16, 0.22), mat(0x6a2a3c), 0, -0.08, 0, bag);
    mk(new THREE.BoxGeometry(0.11, 0.03, 0.05), mat(0xffb347), 0, 0, 0, bag);
    aR.elbow.add(bag);
  }
  if (look.umbrella) {
    // rolled umbrella tipped back over the shoulder
    const um = new THREE.Group();
    um.position.set(0, -0.34, 0);
    um.rotation.x = -0.9;
    mk(new THREE.CylinderGeometry(0.016, 0.016, 1.0, 6), mat(0x23294a), 0, 0.42, 0, um);
    mk(new THREE.CylinderGeometry(0.03, 0.016, 0.5, 8), mat(0x23294a), 0, 0.6, 0, um);
    mk(new THREE.BoxGeometry(0.035, 0.035, 0.14), mat(0x6a3f1e), 0, -0.1, 0.05, um);
    aR.elbow.add(um);
  }

  // ---- legs: hip, knee and ankle; loose pleated trousers (or skirt over dark tights), shoes ----
  const legM = look.skirt ? mat(look.noJacket ? new THREE.Color(look.skin).multiplyScalar(0.92).getHex() : 0x3a3a4c) : mat(look.pants ?? new THREE.Color(suitC).multiplyScalar(0.82).getHex());
  const thigh = look.skirt ? new THREE.CylinderGeometry(0.08, 0.065, 0.5, 8) : new THREE.CylinderGeometry(0.098, 0.074, 0.5, 10);
  const shin = look.skirt ? new THREE.CylinderGeometry(0.062, 0.05, 0.5, 8) : new THREE.CylinderGeometry(0.072, 0.06, 0.5, 10);
  const shoe = new THREE.SphereGeometry(0.074, 10, 8);
  const mkLeg = (sx: number) => {
    const hip = pivot(g, sx * 0.09, 1.02);
    mk(thigh, legM, 0, -0.25, 0, hip);
    const knee = pivot(hip, 0, -0.5);
    mk(new THREE.SphereGeometry(look.skirt ? 0.062 : 0.074, 8, 6), legM, 0, 0, 0, knee);
    mk(shin, legM, 0, -0.25, 0, knee);
    mk(shoe, shoeM, 0, -0.5, 0.05, knee).scale.set(0.85, 0.7, 1.9);
    return { hip, knee };
  };
  const lL = mkLeg(-1);
  const lR = mkLeg(1);
  if (look.skirt) mk(new THREE.CylinderGeometry(0.2, 0.3, 0.42, 18), look.pants !== undefined ? mat(look.pants) : suit, 0, 0.88, 0, g).scale.z = 0.78;

  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.3, 20), new THREE.MeshBasicMaterial({ color: 0x1a0e08, transparent: true, opacity: 0.3 })); // soft warm contact shadow, not a black hole
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.01;
  g.add(shadow);
  g.rotation.order = "YXZ";
  g.scale.set(1.17, 1.05, 1.17); // sturdier than life: thin bodies vanish from above
  g.userData.carry = look.umbrella || look.briefcase || look.purse ? 0.25 : 1;
  // people glow slightly from their own colours so they read as dense glyphs against the floor
  g.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
    if (m && m.isMeshStandardMaterial) { m.emissive = m.color.clone().offsetHSL(0, -0.05, 0.1); m.emissiveIntensity = 0.16; }
  });
  return { group: g, torso, head, legL: lL.hip, legR: lR.hip, kneeL: lL.knee, kneeR: lR.knee, armL: aL.shoulder, armR: aR.shoulder, elbowL: aL.elbow, elbowR: aR.elbow, target: new THREE.Vector3(), phase: 0 };
}

export function LobbyScene3D(props: LobbyCanvasProps) {
  const hostRef = useRef<HTMLDivElement>(null);
  const propsRef = useRef(props);
  propsRef.current = props;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    WALL_H = propsRef.current.floorStyle?.ceiling ?? NORMAL_CEILING;
    // the same look on every device; quality comes from SETTINGS > GRAPHICS (AUTO starts at HIGH and steps down if slow)
    // AUTO draws at one pixel per screen point (sharpness 1.5 only on an explicit HIGH): on phones and retina screens 1.5
    // meant 2.25 times the letter pixels every frame, the main FPS drop since the quality setting (user, Dec 17)
    const qNow = () => (getQuality().q === "auto" ? { ...QUALITY.high, pr: 1 } : QUALITY[getQuality().q as "high"]);
    const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: "high-performance" });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, qNow().pr));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.6;
    // shadows from the ceiling lights: one shadow-casting key light hangs at the fixture nearest the player
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    host.appendChild(renderer.domElement);
    (window as unknown as { __simGl?: THREE.WebGLInfo }).__simGl = renderer.info; // draw-call counts for the perf check
    renderer.domElement.style.display = "block";
    renderer.domElement.style.touchAction = "none";

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x000000);
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
    const target = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType }); // light above 1 survives to be rolled off in the pass, so daylight stays white instead of burning to yellow
    target.depthTexture = new THREE.DepthTexture(2, 2);

    const post = new THREE.Scene();
    const postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const shader = new THREE.ShaderMaterial({ ...asciiShader, uniforms: THREE.UniformsUtils.clone(asciiShader.uniforms) });
    shader.uniforms.tGlyph.value = glyphAtlas();
    shader.uniforms.tScene.value = target.texture;
    shader.uniforms.tDepth.value = target.depthTexture;
    post.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), shader));

    // ---- static world ----
    const tag = document.createElement("div");
    tag.style.cssText = "position:absolute;left:0;top:0;pointer-events:none;white-space:nowrap;font:600 14px ui-monospace,monospace;letter-spacing:.22em;color:#ffb347;text-shadow:0 0 6px #000,0 0 3px #000;display:none;will-change:transform";
    host.appendChild(tag);
    const tagV = new THREE.Vector3();
    // store signs as crisp overlays (user, Dec 16): the ASCII pass blurs small lettering when zoomed out, so each lit
    // name sign also gets its brand's logo and name drawn as real text over the door, readable at any zoom
    const signTags = new Map<string, HTMLDivElement>();
    // the waypoint beacon: a magenta marker over the destination with its name and distance; pinned to the edge when off screen
    const beacon = document.createElement("div");
    beacon.style.cssText = "position:absolute;left:0;top:0;pointer-events:none;white-space:nowrap;display:none;flex-direction:column;align-items:center;font:700 12px ui-monospace,monospace;letter-spacing:.18em;color:#ff4fd8;text-shadow:0 0 8px #000,0 0 4px #000;will-change:transform;z-index:5";
    const beaconText = document.createElement("div");
    beaconText.style.cssText = "padding:3px 8px;background:#05060a;border:1.5px solid #ff4fd8;border-radius:3px;box-shadow:0 0 12px #ff4fd866";
    const beaconArrow = document.createElement("div");
    beaconArrow.textContent = "▼";
    beaconArrow.style.cssText = "font-size:18px;line-height:18px";
    beacon.append(beaconText, beaconArrow);
    host.appendChild(beacon);
    // the lock on whoever you are fighting: a thin red box over them that snaps on and settles (user, Dec 22, Corruptus clip)
    const lock = document.createElement("div"); lock.dataset.testid = "foe-lock";
    lock.style.cssText = "position:absolute;left:0;top:0;width:34px;height:34px;margin:-17px 0 0 -17px;border:2px solid #ff3a24;box-shadow:0 0 10px #ff3a2466,inset 0 0 6px #ff3a2433;pointer-events:none;display:none";
    host.appendChild(lock);
    const lockV = new THREE.Vector3(); let lockT = 0;
    const playerTags = new Map<string, HTMLDivElement>();
    // speech bubbles over whoever is talking (players and NPCs alike), from data/speech.ts
    const bubbles = new Map<string, HTMLDivElement>();
    const bubbleV = new THREE.Vector3();
    const otherSignEls = new Map<string, HTMLDivElement>();
    const ownSignEl = document.createElement("div");
    ownSignEl.style.cssText = "position:absolute;left:0;top:0;pointer-events:none;white-space:nowrap;display:none;align-items:center;gap:8px;padding:4px 12px 4px 4px;background:#05060a;border:2px solid #ffb347;border-radius:4px;font:700 14px ui-monospace,monospace;letter-spacing:.16em;color:#ffb347;box-shadow:0 0 12px #ffb34766;will-change:transform";
    host.appendChild(ownSignEl);
    const signTag = (id: string, key: string) => {
      let el = signTags.get(id);
      if (el) return el;
      const [, , , ...rest] = key.split("-");
      const brand = brandOf(rest.join("-"));
      const lg = brand.logo;
      el = document.createElement("div");
      el.style.cssText = `position:absolute;left:0;top:0;pointer-events:none;white-space:nowrap;display:none;align-items:center;gap:8px;padding:4px 12px 4px 4px;background:#05060a;border:2px solid ${lg.fg};border-radius:4px;font:700 14px ui-monospace,monospace;letter-spacing:.16em;color:${lg.fg};box-shadow:0 0 10px ${lg.fg}55;will-change:transform`;
      const mark = document.createElement("img"); mark.src = brandEmblemImage(brand.name, 96) || storeLogoImage(brand.name, 96); mark.alt = ""; mark.style.cssText = "width:44px;height:44px;border-radius:3px";
      const nm = document.createElement("span"); nm.textContent = brand.name;
      el.append(mark, nm);
      host.appendChild(el);
      signTags.set(id, el);
      return el;
    };
    const roomPlanes = [new THREE.Plane(), new THREE.Plane(), new THREE.Plane(), new THREE.Plane()];
    let viewRect: { x0: number; x1: number; y0: number; y1: number } | null = null;
    const { floorWidth: W, floorHeight: H, floorRows } = propsRef.current;
    const floorTex = (() => {
      const c = document.createElement("canvas");
      c.width = 512;
      c.height = 512;
      const g = c.getContext("2d")!;
      // each floor has its own material and pattern (data/floor-styles.ts); a light polished floor if none is given
      const style = propsRef.current.floorStyle;
      if (style) paintFloor(g, style, W + H);
      else {
        g.fillStyle = "#b09a82";
        g.fillRect(0, 0, 512, 512);
        g.strokeStyle = "#a28c74";
        g.lineWidth = 2;
        for (let i = 0; i <= 512; i += 128) {
          g.beginPath(); g.moveTo(i, 0); g.lineTo(i, 512); g.stroke();
          g.beginPath(); g.moveTo(0, i); g.lineTo(512, i); g.stroke();
        }
      }
      // a real, imperfect floor (user, Dec 17): uneven tone, scuffs where people walk, stains, chips, dust and dirty grout
      {
        let sd = 12345;
        const rnd = () => ((sd = (sd * 1664525 + 1013904223) >>> 0) / 4294967296);
        // uneven tone: big soft blotches, lighter and darker
        for (let i = 0; i < 24; i++) {
          const x = rnd() * 512, y = rnd() * 512, r = 60 + rnd() * 90;
          const gr = g.createRadialGradient(x, y, 0, x, y, r);
          gr.addColorStop(0, rnd() < 0.55 ? `rgba(30,30,32,${0.015 + rnd() * 0.02})` : `rgba(255,250,240,${0.015 + rnd() * 0.02})`); gr.addColorStop(1, "rgba(0,0,0,0)");
          g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2);
        }
        // scuffs: short dark arcs from shoes and dragged chairs
        g.lineCap = "round";
        for (let i = 0; i < 10; i++) {
          const x = rnd() * 512, y = rnd() * 512, a = rnd() * Math.PI * 2, len = 6 + rnd() * 26;
          g.strokeStyle = `rgba(20,18,16,${0.08 + rnd() * 0.14})`; g.lineWidth = 0.6 + rnd() * 1.6;
          g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + Math.cos(a + 0.4) * len * 0.5, y + Math.sin(a + 0.4) * len * 0.5, x + Math.cos(a) * len, y + Math.sin(a) * len); g.stroke();
        }
        // stains: irregular rings, like a coffee cup or a mopped spill that dried
        for (let i = 0; i < 0; i++) {
          const x = rnd() * 512, y = rnd() * 512, r = 6 + rnd() * 20;
          g.strokeStyle = `rgba(70,45,20,${0.10 + rnd() * 0.12})`; g.lineWidth = 1 + rnd() * 1.5;
          g.beginPath();
          for (let k = 0; k <= 24; k++) { const a = (k / 24) * Math.PI * 2; const rr = r * (0.85 + rnd() * 0.3); if (k) g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); else g.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
          g.stroke();
          g.fillStyle = `rgba(70,45,20,${0.03 + rnd() * 0.04})`; g.fill();
        }
        // chips and hairline cracks: short jagged lines (a kept office: only a few)
        for (let i = 0; i < 3; i++) {
          let x = rnd() * 512, y = rnd() * 512, a = rnd() * Math.PI * 2;
          g.strokeStyle = `rgba(10,10,10,${0.18 + rnd() * 0.15})`; g.lineWidth = 0.7;
          g.beginPath(); g.moveTo(x, y);
          for (let k = 0; k < 3 + rnd() * 6; k++) { a += (rnd() - 0.5) * 1.4; x += Math.cos(a) * (3 + rnd() * 6); y += Math.sin(a) * (3 + rnd() * 6); g.lineTo(x, y); }
          g.stroke();
        }
        // dust and grit
        for (let i = 0; i < 1400; i++) { g.fillStyle = rnd() < 0.7 ? `rgba(0,0,0,${0.05 + rnd() * 0.12})` : `rgba(255,255,255,${0.05 + rnd() * 0.1})`; g.fillRect(rnd() * 512, rnd() * 512, 1, 1); }
      }
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.repeat.set(W / 4, H / 4);
      return t;
    })();
    const floorM = new THREE.MeshStandardMaterial({ map: floorTex, color: propsRef.current.bright && !propsRef.current.floorStyle ? 0xd8d8d8 : 0xffffff, roughness: 0.9, metalness: 0.05 });
    markFloor(floorM);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, H), floorM);
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(W / 2, 0, H / 2);
    floor.receiveShadow = true;
    scene.add(floor);
    const keyLight = new THREE.DirectionalLight(0xffe0bb, 1.1);
    const AMB_WARM = new THREE.Color(0x868078), AMB_DAY = new THREE.Color(0xd6dde6), AMB_VAULT = new THREE.Color(0x5a5e9a), AMB_OFFICE = new THREE.Color(0xe4e6e8);
    const SKY_WARM = new THREE.Color(0xf2e6d4), SKY_DAY = new THREE.Color(0xeef5ff);
    const KEY_WARM = new THREE.Color(0xf6ecdc), KEY_DAY = new THREE.Color(0xfff9f0);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(qNow().shadow, qNow().shadow);
    keyLight.shadow.camera.left = -16; keyLight.shadow.camera.right = 16;
    keyLight.shadow.camera.top = 16; keyLight.shadow.camera.bottom = -16;
    keyLight.shadow.camera.near = 1; keyLight.shadow.camera.far = 40;
    keyLight.shadow.bias = -0.0008;
    keyLight.shadow.radius = 9; // soft-edged shadows (user, Dec 17: "our issue is shadows")
    scene.add(keyLight, keyLight.target);
    // a second fixture throws a second, fainter shadow in another direction, like a real room with several lights
    // (phones keep one shadow-casting light for speed)
    const fillLight = keyLight.clone() as THREE.DirectionalLight;
    fillLight.intensity = 0.35;
    fillLight.shadow = keyLight.shadow.clone();
    fillLight.castShadow = false; // a second shadow pass cost too many frames; the fill still lights from the other side
    scene.add(fillLight, fillLight.target);
    /** Everything solid casts a shadow under the lights; flat things (rugs, inlays) only take them. */
    const shade = (o: THREE.Object3D, cast = true) => o.traverse((c) => { if ((c as THREE.Mesh).isMesh) { const beam = (c as THREE.Mesh).material === BEAM_MAT; c.castShadow = cast && !beam; c.receiveShadow = !beam; } });

    if (!propsRef.current.bright) {
      // lobby identity: a lit runner from the entrance to reception, floor inlay at the lifts, wall sconces
      const runner = box(4, 0.03, 18, mat(0x8a4660, 0x5a2a40, 0.9));
      runner.position.set(W / 2, 0.01, 18);
      scene.add(runner);
      for (const dx of [-2, 2]) {
        const edge = box(0.08, 0.04, 18, mat(0x000000, NEON.amber, 1.1));
        edge.position.set(W / 2 + dx, 0.03, 18);
        scene.add(edge);
      }
      for (const z of [104.1, 124.8]) {
        const inlay = box(30, 0.03, 0.08, mat(0x000000, NEON.cyan, 0.7));
        inlay.position.set(W / 2, 0.03, z);
        scene.add(inlay);
      }
      for (let z = 5; z < H - 3; z += 5) {
        for (const x of [1.15, W - 1.15]) {
          const sconce = box(0.25, 0.7, 0.25, mat(0x000000, 0xffd9a0, 3));
          sconce.position.set(x, 1.8, z + 0.5);
          scene.add(sconce);
        }
      }
    }
    // walls carry a faint glow of their own colour and a lit cap along the top, so they always read as clean shapes
    // like a top-down video game, never as black holes between the lamps (user, Dec 17: "look like a video game")
    const wallC = propsRef.current.floorStyle?.wall ?? 0x3c4150;
    const cutU = { uP: { value: new THREE.Vector3() }, uC: { value: new THREE.Vector3() } };
    const wallM = new THREE.MeshStandardMaterial({ color: new THREE.Color(wallC).lerp(new THREE.Color(0xe6d6bf), 0.62), roughness: 0.85, emissive: new THREE.Color(wallC).lerp(new THREE.Color(0xd8b89a), 0.4), emissiveIntensity: 0.22 });
    // walls between the camera and you are cut down to a low stub, so you are never lost behind one (like any
    // good top-down game); the cut follows you and turns with the camera
    const cutWall = (m: THREE.Material) => {
      // walls between the camera and you step down out of the way (user, Dec 18: "these gaps are odd"; Dec 22: "it looks
      // rough"): each wall block lowers itself whole to a low stub and keeps its top, so no slice ever shows its hollow inside
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uP = cutU.uP; sh.uniforms.uC = cutU.uC;
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nuniform vec3 uP; uniform vec3 uC;")
          .replace("#include <begin_vertex>", `#include <begin_vertex>
#ifdef USE_INSTANCING
  {
    vec3 ctr = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    vec2 toCam = normalize(uC.xz - uP.xz + vec2(0.0, 0.0001));
    vec2 dv = ctr.xz - uP.xz;
    float along = dot(dv, toCam);
    float perp = length(dv - toCam * along);
    float r = 2.6 + along * 0.22;
    float cut = smoothstep(r, r - 1.0, perp) * smoothstep(0.2, 0.9, along) * (1.0 - smoothstep(9.0, 10.5, along));
    float lim = mix(8.0, 0.4, cut) + 0.03 * step(3.9, ctr.y);
    transformed.y = min(transformed.y, lim - ctr.y);
  }
#endif`);
      };
    };
    // plaster above, wood wainscot below with stiles and a rail, a dark baseboard and a crown line at the top: drawn in the
    // wall's own shader from where each point is, so thousands of wall tiles still cost one draw
    const panelWall = (m: THREE.Material) => {
      cutWall(m);
      const cut = m.onBeforeCompile;
      m.onBeforeCompile = (sh, r) => {
        cut.call(m, sh, r);
        sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP; varying vec3 vWN;")
          .replace("#include <project_vertex>", "#include <project_vertex>\n  vWP = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz; vWN = normal;");
        sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWP; varying vec3 vWN;")
          .replace("#include <color_fragment>", `#include <color_fragment>
  if (abs(vWN.y) < 0.5) {
    float y = vWP.y, u = abs(vWN.x) > 0.5 ? vWP.z : vWP.x;
    vec3 wood = mix(vec3(0.30, 0.17, 0.10), diffuseColor.rgb * 0.62, 0.35);
    float pu = abs(fract(u / 1.5) - 0.5) * 1.5;               // 0 mid panel, 0.75 at a stile
    float inner = step(pu, 0.56) * step(0.38, y) * step(y, 1.12);
    float bevel = inner * (1.0 - step(pu, 0.50) * step(0.45, y) * step(y, 1.05));
    vec3 low = wood * (inner > 0.5 ? 1.22 : 1.0) * (bevel > 0.5 ? 0.62 : 1.0);
    if (y < 0.2) low = wood * 0.5;
    if (y > 1.28) low = wood * 1.7;
    vec3 up = diffuseColor.rgb * (0.94 + 0.06 * step(0.5, fract(u / 6.0)));
    diffuseColor.rgb = y < 1.38 ? low : up;
    if (y > 1.38 && y < 1.46) diffuseColor.rgb *= 0.7;
  } else diffuseColor.rgb = vec3(0.16, 0.105, 0.07);`)
          .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n  if (abs(vWN.y) > 0.5) totalEmissiveRadiance *= 0.25;"); // tops are dark wood, not a glowing slab
      };
    };
    panelWall(wallM); softLight(wallM, 0.68);
    markAlpha(wallM, 0.96);
    const capM = mat(0x000000, new THREE.Color(wallC).lerp(new THREE.Color(0x8a6242), 0.7).getHex(), 0.45);
    cutWall(capM);
    const glassM = new THREE.MeshBasicMaterial({ color: 0xcfe4e6, transparent: true, opacity: 0.1, depthWrite: false });
    // glass fronts are one thin clear pane a tile between slim bronze posts, on a low sill with a head rail: the ends of each
    // tile's glass used to catch the light and read as white stripes
    const frameM = mat(0x4e4236); cutWall(frameM);
    const glassFront = (x: number, y: number, v: boolean, n: number) => {
      const X0 = x + 0.5, Z0 = y + 0.5, w = v ? 0.12 : 1, d = v ? 1 : 0.12;
      put(v ? "glass-v" : "glass-h", v ? 0.02 : 1, 2.9, v ? 1 : 0.02, glassM, X0, 1.7, Z0);
      put(v ? "sill-v" : "sill-h", w * (v ? 2 : 1), 0.24, d * (v ? 1 : 2), frameM, X0, 0.12, Z0);
      put(v ? "head-v" : "head-h", w, 0.14, d, frameM, X0, 3.2, Z0);
      if (n % 3 === 0) put("mullion", 0.08, 3.0, 0.08, frameM, X0, 1.7, Z0);
    };
    const windowM = new THREE.MeshStandardMaterial({ color: 0x1a2a38, emissive: 0x6fb8ff, emissiveIntensity: 0.55, roughness: 0.1 });
    // Every wall, counter, window and trim tile is one instance of a shared mesh: a floor has thousands of them, and
    // drawing each as its own object was what made phones crawl.
    const batches = new Map<string, { w: number; h: number; d: number; m: THREE.Material; at: number[]; shadow: boolean }>();
    const put = (key: string, w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) => {
      let b = batches.get(key);
      if (!b) { b = { w, h, d, m, at: [], shadow: false }; batches.set(key, b); }
      b.at.push(x, y, z);
    };
    const counterM = mat(0x2a2d3a), counterTopM = mat(0x8a5a34, 0x5a3416, 0.35), trimM = mat(0x000000, propsRef.current.floorStyle?.trim ?? NEON.cyan, 1.6);
    floorRows.forEach((row, y) => {
      for (let x = 0; x < row.length; x++) {
        if (row[x] === "R") {
          put("counter", 1, 1.05, 1, counterM, x + 0.5, 0.52, y + 0.5);
          put("counter-top", 1, 0.05, 1, counterTopM, x + 0.5, 1.07, y + 0.5);
          continue;
        }
        if (row[x] !== "#") continue;
        const south = y === H - 1;
        const outer = x === 0 || y === 0 || x === row.length - 1 || y === H - 1;
        const low = propsRef.current.bright && !outer;
        const front = W === PLATE.width ? glassFrontAt(x, y, floorRows[H - 1]?.[Math.floor(W / 2)] === ".") : null;
        const shopFront = front === "v";
        if (front === "h") { glassFront(x, y, false, x); continue; }
        const showroom = south && (x < PLATE.showX0 || x > PLATE.showX1) && x > 0 && x < row.length - 1;
        // windows run along every outer wall, so a corner lot has them on both of its outer sides (user, Dec 17); the
        // south wall stays low for the camera, so its windows are a low strip of glass
        const window_ = outer && ((y === 0 || y === H - 1) ? x : y) % 5 < 3 && x > 0 && x < row.length - 1 || (outer && (x === 0 || x === row.length - 1) && y % 5 < 3 && y > 0 && y < H - 1);
        if (shopFront) { glassFront(x, y, true, y); continue; }
        if (showroom) { glassFront(x, y, false, x); continue; }
        if (window_ && south) { put("window-low", 1, 0.4, 1, windowM, x + 0.5, 0.2, y + 0.5); continue; }
        if (window_) { put("window", 1, WALL_H, 1, windowM, x + 0.5, WALL_H / 2, y + 0.5); continue; }
        const h = south ? 0.4 : low ? 1.5 : WALL_H;
        put(`wall-${h}`, 1, h, 1, wallM, x + 0.5, h / 2, y + 0.5);
        if (h === WALL_H) put("wall-cap", 1, 0.06, 1, capM, x + 0.5, WALL_H + 0.03, y + 0.5);
        if (low) put("trim", 0.22, 0.06, 0.22, trimM, x + 0.5, h + 0.02, y + 0.5);
      }
    });
    // solid rock (the tunnels): black ground, one strip per run, so nothing shows behind the brick and it never covers you
    const rock: Array<[number, number, number]> = [];
    floorRows.forEach((row, y) => { for (const m of row.matchAll(/%+/g)) rock.push([m.index!, y, m[0].length]); });
    if (rock.length) {
      const lids = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0x000000 }), rock.length);
      const at = new THREE.Matrix4();
      rock.forEach(([x, y, n], i) => lids.setMatrixAt(i, at.makeScale(n, 1, 1).setPosition(x + n / 2, 0.04, y + 0.5)));
      scene.add(lids);
    }
    {
      const m4 = new THREE.Matrix4();
      for (const b of batches.values()) {
        const n = b.at.length / 3;
        const inst = new THREE.InstancedMesh(new THREE.BoxGeometry(b.w, b.h, b.d), b.m, n);
        for (let i = 0; i < n; i++) inst.setMatrixAt(i, m4.makeTranslation(b.at[i * 3], b.at[i * 3 + 1], b.at[i * 3 + 2]));
        inst.instanceMatrix.needsUpdate = true;
        inst.receiveShadow = true;
        scene.add(inst);
      }
    }
    // window light on the floor (user, Dec 20, the @ansenjeo chapel clip: light painted on the floor in the window's shape):
    // every outer window throws a pool of daylight onto the floor inside it, the panes and mullions showing in the light,
    // longer when the sun is low and leaning with the hour; additive decals, no lights, so FPS holds. The ASCII pass turns
    // them into bright, window-shaped patches of letters. Faded out at night.
    const winPools: Array<{ mesh: THREE.InstancedMesh; side: "n" | "s" | "w" | "e" }> = [];
    {
      const spots: Record<"n" | "s" | "w" | "e", number[]> = { n: [], s: [], w: [], e: [] };
      floorRows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          if (row[x] !== "#") continue;
          const outer = x === 0 || y === 0 || x === row.length - 1 || y === H - 1;
          if (!outer) continue;
          const win = ((y === 0 || y === H - 1) ? x : y) % 5 < 3 && ((y === 0 || y === H - 1) ? x > 0 && x < row.length - 1 : y > 0 && y < H - 1);
          if (!win) continue;
          const side = y === 0 ? "n" : y === H - 1 ? "s" : x === 0 ? "w" : "e";
          const ix = side === "w" ? x + 1 : side === "e" ? x - 1 : x, iy = side === "n" ? y + 1 : side === "s" ? y - 1 : y;
          if (floorRows[iy]?.[ix] === "#" || floorRows[iy]?.[ix] === undefined) continue; // only where floor lies inside
          spots[side].push(x, y);
        }
      });
      const tex = windowLightTexture();
      const m4 = new THREE.Matrix4(), rot = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      (["n", "s", "w", "e"] as const).forEach((side) => {
        const at = spots[side]; const n = at.length / 2; if (!n) return;
        const mat = new THREE.MeshBasicMaterial({ map: tex, color: 0xfff1d0, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false });
        const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 3.4), mat, n);
        const yaw = side === "n" ? 0 : side === "s" ? Math.PI : side === "w" ? -Math.PI / 2 : Math.PI / 2;
        e.set(-Math.PI / 2, 0, 0); rot.makeRotationFromEuler(e);
        for (let i = 0; i < n; i++) {
          const x = at[i * 2], y = at[i * 2 + 1];
          // the pool starts at the inner face of the wall and runs 3.4 tiles into the room
          const dx = side === "w" ? 1 : side === "e" ? -1 : 0, dz = side === "n" ? 1 : side === "s" ? -1 : 0;
          q.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, yaw, "YXZ"));
          m4.compose(new THREE.Vector3(x + 0.5 + dx * 2.2, 0.025, y + 0.5 + dz * 2.2), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2)), new THREE.Vector3(1, 1, 1));
          mesh.setMatrixAt(i, m4);
        }
        void rot;
        mesh.instanceMatrix.needsUpdate = true;
        mesh.renderOrder = 1;
        scene.add(mesh);
        winPools.push({ mesh, side });
      });
    }
    // ---- ceilings: the camera looks down through the ceiling of the room you are in, and nowhere else ----
    // every other room on the plate has a black lid at wall height, so what is inside stays unseen; the lid over the
    // room you walk into fades away like lifting fog
    const roofs: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; r: { x0: number; x1: number; y0: number; y1: number } }> = [];
    let privLids: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; r: { x0: number; x1: number; y0: number; y1: number } }> = [];
    let privKey = "";
    if (W === PLATE.width && H === PLATE.height && floorRows.length) {
      const lobbyPlan = floorRows[H - 1]?.[Math.floor(W / 2)] === ".";
      const edges = lobbyPlan ? PLATE.lobbyEdges : PLATE.upperEdges;
      const rects = plateRooms(edges);
      for (const r of rects) {
        // a haze, not a wall of black: you still make out shapes in the rooms around you, fainter the farther they are
        const mat = new THREE.MeshBasicMaterial({ color: 0x140d0a, transparent: true, opacity: 0.35, depthWrite: false });
        const mesh = new THREE.Mesh(new THREE.PlaneGeometry(r.x1 - r.x0 + 1, r.y1 - r.y0 + 1), mat);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set((r.x0 + r.x1 + 1) / 2, WALL_H + 0.06, (r.y0 + r.y1 + 1) / 2);
        mesh.renderOrder = 5;
        scene.add(mesh);
        roofs.push({ mesh, mat, r });
      }
    }
    // greenery along the north wall (solarpunk) and a neon sign over the lifts
    for (let x = 2; x < W - 2 && !propsRef.current.bright; x += 2) {
      const vine = new THREE.Mesh(new THREE.IcosahedronGeometry(0.4 + Math.random() * 0.3, 0), mat(0x2c8f45, 0x0b3a18, 0.6));
      vine.position.set(x + Math.random(), 2.2 + Math.random() * 0.8, 1.15);
      scene.add(vine);
    }
    if (!propsRef.current.bright) {
      const sign = box(8, 0.5, 0.1, mat(0x000000, NEON.magenta, 4));
      sign.position.set(W / 2, 3.4, 1.1);
      scene.add(sign);
    }

    const lift = propsRef.current.bright ? 3.4 : 1.6;
    const ambient = new THREE.AmbientLight(0x8a7462, 1.5 * lift); // brighter (user, Dec 17: "it's dark") // low fill so the key light casts real shadows (user, Dec 17)
    const hemi = new THREE.HemisphereLight(0xffd9b0, 0x2a1a14, 1.2 * lift);
    scene.add(ambient, hemi);
    // neon that rings out when the building is neglected: magenta and cyan lights that follow the player and flicker
    const neonA = new THREE.PointLight(0xff2fd0, 0, 40, 1.2);
    const neonB = new THREE.PointLight(0x00e5ff, 0, 40, 1.2);
    scene.add(neonA, neonB);
    let vaultAt: { x0: number; x1: number; y0: number; y1: number } | null = null;
    let fightLit = 0; const fightDir = { x: 9, z: 5 }; const FIGHT_RED = new THREE.Color(0xff1c0c), FIGHT_ORANGE = new THREE.Color(0xff7a18), FIGHT_KEY = new THREE.Color(0xff8a4a);
    const pl = (c: number, i: number, x: number, y: number, z: number, d = 14) => {
      const l = new THREE.PointLight(c, i * 3, d * 1.3, 1.4);
      l.position.set(x, y, z);
      scene.add(l);
      return l;
    };
    const towerLights = { cool: [] as THREE.PointLight[], warm: [] as THREE.PointLight[] };
    if (propsRef.current.bright) {
      // tower floor: cool strip lights down the hallway, warm light in every suite, amber at the lifts
      if (W * H > 3000) {
        // the plate is far too big for a light per spot, so a few lights follow the player along the hall and suites
        // light comes from the lighting objects (pendants, lamps, machines), see placeSources
        pl(NEON.amber, 30, 3, 2.5, H / 2, 16);
      } else {
        for (let x = 8; x < W - 4; x += 14) pl(0x9ad8ff, 70, x, 3, H / 2, 24);
        for (let sx = 21; sx < W; sx += 36) { pl(0xffd9a0, 260, sx, 2.8, H * 0.2, 36); pl(0xffd9a0, 260, sx, 2.8, H * 0.8, 36); }
        pl(NEON.amber, 30, 3, 2.5, H / 2, 16);
      }
    } else {
      pl(NEON.magenta, 40, W / 2, 3, 3);
      pl(NEON.cyan, 30, 20.5, 2.5, 9.5);
      pl(NEON.green, 18, 4, 2.5, 4);
      pl(NEON.green, 18, W - 4, 2.5, 4);
      // lit fixtures: cash machine, vending machine, payphone, reception
      pl(NEON.cyan, 22, 5, 2.4, 9, 9);
      pl(NEON.magenta, 22, 34, 2.4, 9, 9);
      pl(NEON.amber, 20, 5, 2.4, 20, 9);
      pl(0x9ad8ff, 26, 20, 3, 10, 12);
    }
    // no light follows the player (user, Dec 17: "there's a spotlight on him at all times"): he is lit only by the room
    const playerLight = pl(0xffe6c4, 0, 0, 3, 0, 2.6);

    // Building lighting: warm-white ceiling fixtures on a grid so every part of
    // the lobby is lit like a real office, with the neon accents on top.
    const FIXTURE = 0xffe9c4;
    // Big floors cannot afford a light per fixture (the shader would choke), so a small
    // pool of fixture lights hops between the grid cells nearest the player.
    const fixturePool: THREE.PointLight[] = [];
    const bigFloor = W * H > 3000;
    // the nearest lighting objects to the player get a real light each (a pool, so big floors stay fast); between
    // them the floor falls into shadow and dark corners (user, Dec 17)
    type LightSource = { x: number; z: number; y: number; c: number; i: number; d: number; fire?: boolean };
    const lightSources: LightSource[] = [];
    let lightsDirty = true;
    let lastLightAt = 0;
    const sourcePool: THREE.PointLight[] = [];
    let liveLights = qNow().lights;
    if (bigFloor) for (let i = 0; i < 12; i++) { const l = new THREE.PointLight(0xffcf8a, 0, 12, 1.6); scene.add(l); sourcePool.push(l); }
    const sunHour = { v: 12, day: 0, reach: 1 };
    const lampBoost = { v: 1 };
    const lampDir = { x: -5, z: -7, on: 0 };
    const placeSources = (px: number, pz: number, now: number) => {
      if (!lightsDirty && now - lastLightAt < 250) return;
      lightsDirty = false; lastLightAt = now;
      const near = lightSources.map((s2) => ({ s2, d: (s2.x - px) ** 2 + (s2.z - pz) ** 2 })).sort((a, b) => a.d - b.d).slice(0, Math.min(sourcePool.length, liveLights));
      sourcePool.forEach((l, k) => {
        const n = near[k];
        if (!n) { l.intensity = 0; return; }
        l.position.set(n.s2.x, n.s2.y, n.s2.z); l.color.setHex(n.s2.c); l.intensity = n.s2.i * lift * lampBoost.v; l.distance = n.s2.d;
        l.userData.base = n.s2.i * lift * lampBoost.v; l.userData.fire = !!n.s2.fire;
      });
    };
    if (bigFloor) {
      // (the old even grid of fixture lights is gone: light comes only from lighting objects)
    } else {
      for (let fx = 5; fx < W; fx += 10) {
        for (let fz = 5; fz < H && !propsRef.current.bright; fz += 10) {
          const l = new THREE.PointLight(FIXTURE, 26, 16, 1.1);
          l.position.set(fx, 2.8, fz);
          scene.add(l);
        }
      }
    }
    const lightFixtures = (px: number, pz: number) => {
      const cx = Math.round((px - 5) / 10) * 10 + 5;
      const cz = Math.round((pz - 5) / 10) * 10 + 5;
      let i = 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -2; dx <= 2; dx++) fixturePool[i++]?.position.set(Math.max(5, cx + dx * 10), 2.8, Math.max(5, cz + dz * 10));
    };

    // ---- props ----
    const propMeshes = new Map<string, THREE.Object3D>();
    const overhead = new Set<THREE.Object3D>(), waters = new Set<THREE.Object3D>();
    const lastPropsRef: { props?: unknown; fixtures?: unknown } = {};
    const syncProps = (list: LobbyCanvasObject[]) => {
      // the lighting objects are where the light comes from (user, Dec 17): pendants, floor lamps, lit lamps, machines
      lightSources.length = 0;
      vaultAt = null;
      for (const o of list) { const v = /^paving-vault-(\d+)x(\d+)$/.exec(o.spriteKey); if (v) { const w = Number(v[1]) / 2 + 1, h = Number(v[2]) / 2 + 1; vaultAt = { x0: o.x - w, x1: o.x + w, y0: o.y - h, y1: o.y + h }; } }
      for (const o of list) {
        const sk = o.spriteKey;
        if (sk === "pendant") lightSources.push({ x: o.x + 0.5, z: o.y + 0.5, y: WALL_H - 1.3, c: 0xffcf8a, i: 70, d: 14 });
        else if (sk === "fountain") lightSources.push({ x: o.x + 0.5, z: o.y + 0.5, y: 2.8, c: 0xb8e4e8, i: 16, d: 11 }); // lit from the water
        else if (sk === "floorlamp" || sk === "lamp-lit") lightSources.push({ x: o.x + 0.5, z: o.y + 0.5, y: 2.0, c: 0xffc070, i: 34, d: 9 });
        else if (sk === "campfire") lightSources.push({ x: o.x + 0.5, z: o.y + 0.5, y: 0.7, c: 0xff8a32, i: 22, d: 8, fire: true });
        else if (sk === "barrel-fire") lightSources.push({ x: o.x + 0.5, z: o.y + 0.5, y: 1.4, c: 0xff7a2a, i: 26, d: 9, fire: true });
        else if (sk === "crt-tv") lightSources.push({ x: o.x + 0.5, z: o.y + 1.0, y: 1.0, c: 0x6ab8ff, i: 10, d: 6, fire: true });
        else if (/^(vending|atm|payphone)/.test(sk)) lightSources.push({ x: o.x + 0.5, z: o.y + 0.5, y: 1.6, c: /^vending/.test(sk) ? 0xffe0b8 : /^atm/.test(sk) ? 0xc4e4f0 : 0xffdca8, i: 9, d: 5 });
        else if (sk.startsWith("namesign-") || (sk.startsWith("shopsign") && !sk.includes("vacant"))) lightSources.push({ x: o.x + 0.5, z: o.y + 0.5, y: 3.2, c: 0xffd7a0, i: 22, d: 8 });
      }
      lightsDirty = true;
      // what people sit at: chairs and stools turn to face the desk, table or counter beside them, and a desk turns
      // its terminal toward its chair (user, Dec 18: the chair sat backward)
      const workAt = new Set<string>(), seatAt = new Set<string>();
      for (const o of list) {
        if (/^(desk|table|bar-counter|pool-table|reception)/.test(o.spriteKey)) workAt.add(`${o.x},${o.y}`);
        if (o.spriteKey === "chair-office" || o.spriteKey === "chair-stool") seatAt.add(`${o.x},${o.y}`);
      }
      // tables set end to end are one meeting table (user, Dec 18: "too skinny"): desk height and a full tile deep, laid
      // along the row; a lone table stays a low coffee table
      const tableAt = new Set<string>();
      for (const o of list) if (o.spriteKey === "table") tableAt.add(`${o.x},${o.y}`);
      const fitTable = (m: THREE.Object3D, o: { x: number; y: number }) => {
        const top = m.children[0]; if (!top) return;
        const alongX = tableAt.has(`${o.x - 1},${o.y}`) || tableAt.has(`${o.x + 1},${o.y}`);
        const alongY = tableAt.has(`${o.x},${o.y - 1}`) || tableAt.has(`${o.x},${o.y + 1}`);
        if (!alongX && !alongY) { top.scale.set(1, 1, 1); top.position.y = 0; m.rotation.y = 0; return; }
        top.scale.set(1.02, 1.9, 1.65); top.position.y = 0.38;
        m.rotation.y = alongY && !alongX ? Math.PI / 2 : 0;
      };
      const facingTo = (o: { x: number; y: number }, set: Set<string>) => {
        for (const [dx, dy] of [[0, -1], [0, 1], [1, 0], [-1, 0]]) if (set.has(`${o.x + dx},${o.y + dy}`)) return Math.atan2(dx, dy);
        return null;
      };
      // a piece turned by hand faces that way, whatever stands beside it (ARRANGE; user, Dec 23)
      const turnTo = (m: THREE.Object3D, o: LobbyCanvasObject) => { if (o.face) m.rotation.y = { s: 0, e: Math.PI / 2, n: Math.PI, w: -Math.PI / 2 }[o.face] - (o.spriteKey.startsWith("sofa") && o.spriteKey.endsWith("south") ? Math.PI : 0); };
      for (const o of list) {
        const key = o.id ?? `${o.spriteKey}@${o.x},${o.y}`;
        let existing = propMeshes.get(key);
        const spot = `${o.x},${o.y},${o.face ?? ""}`;
        // carried to another tile or turned: draw it afresh there
        if (existing && existing.userData.spot !== spot) { scene.remove(existing); overhead.delete(existing); waters.delete(existing); propMeshes.delete(key); existing = undefined; }
        if (existing && existing.userData.spriteKey === o.spriteKey) {
          // pieces go up one by one, so a chair may stand before its desk: turn them again as neighbours arrive
          if (o.spriteKey === "chair-office" || o.spriteKey === "chair-stool") { const r = facingTo(o, workAt); if (r !== null) existing.rotation.y = r; }
          else if (o.spriteKey.startsWith("desk")) { const r = facingTo(o, seatAt); if (r !== null) existing.rotation.y = r; }
          else if (o.spriteKey === "table") fitTable(existing, o);
          turnTo(existing, o);
          continue;
        }
        // doors keep their mesh and glide open or shut instead of jumping
        if (existing?.userData.slide && existing.userData.spriteKey.replace("-open", "") === o.spriteKey.replace("-open", "")) {
          existing.userData.spriteKey = o.spriteKey;
          existing.userData.wantOpen = o.spriteKey.includes("-open");
          continue;
        }
        if (existing) { scene.remove(existing); overhead.delete(existing); waters.delete(existing); }
        const m = buildProp(o);
        if (m.userData.over !== undefined || m.userData.tall !== undefined) overhead.add(m);
        if (m.userData.water) waters.add(m);
        if (o.spriteKey === "chair-office" || o.spriteKey === "chair-stool") { const r = facingTo(o, workAt); if (r !== null) m.rotation.y = r; }
        else if (o.spriteKey.startsWith("desk")) { const r = facingTo(o, seatAt); if (r !== null) m.rotation.y = r; }
        else if (o.spriteKey === "table") fitTable(m, o);
        turnTo(m, o); m.userData.spot = spot;
        // only people and furniture-sized things cast; flat and wall-mounted things only receive
        shade(m, /^(desk|reception|sofa|bench|chair|planter|vending|atm|payphone|plant|cooler|table|bed|toilet|floorlamp|barrel|tent|column|fountain|gardenbed)/.test(o.spriteKey));
        if (m.userData.slide) m.userData.wantOpen = o.spriteKey.includes("-open");
        propMeshes.set(key, m);
        measure(m);
        scene.add(m);
      }
      // what is no longer on the floor leaves the picture too: things picked up, trucks gone, and whatever the floor you
      // came from still had listed on the first frame here (its shelves and signs used to stand around in the basements)
      const here = new Set(list.map((o) => o.id ?? `${o.spriteKey}@${o.x},${o.y}`));
      for (const [key, m] of propMeshes) if (!here.has(key)) { scene.remove(m); overhead.delete(m); waters.delete(m); propMeshes.delete(key); }
    };

    // ---- actors ----
    const rigs = new Map<string, Rig>();
    const rigFor = (a: LobbyActorPosition & { identity?: string }, isPlayer: boolean) => {
      const id = isPlayer ? "__player" : a.id ?? `${a.kind}`;
      let r = rigs.get(id);
      if (!r) {
        const role = isPlayer ? (a.identity === "girl" ? "girl" : "boy") : a.kind ?? "visitor";
        r = buildPerson(isPlayer ? LOOKS[role] ?? LOOKS.boy : dress(role, id, LOOKS[role] ?? LOOKS.visitor));
        // the imported hero model reads as a hunched monster through the ASCII pass; the hero uses the same slender
        // hand-built body as everyone else until a proper model is made
        if (USE_HERO_MODEL && isPlayer && role === "boy") attachAvatar(r);
        const pk = parsePetKind(role), ak = agentKindColor(role);
        if (pk || ak !== null) {
          // a pet keeps a hidden body (so every person system still has its rig) and shows the animal instead
          const rg = r.group;
          rg.traverse((o) => { if (o !== rg) o.visible = false; });
          const pm = pk ? petModel(pk.species, pk.color, pk.size) : agentModel(ak!);
          pm.traverse((o) => { o.visible = true; });
          r.group.add(pm); r.group.userData.pet = pm;
        }
        if (role === "collector") {
          // the Banco Ombra notepad: always in hand, and it doubles as a weapon
          const pad = new THREE.Group();
          const sheet = box(0.2, 0.28, 0.04, mat(0xf2efe4, 0x2a2a20, 0.4));
          const spine = box(0.2, 0.04, 0.05, mat(0xff3df2, 0xff3df2, 1.2));
          spine.position.y = 0.14;
          pad.add(sheet, spine);
          pad.position.set(0, -0.42, 0.08);
          r.elbowL.add(pad);
        }
        r.group.position.set(a.x + 0.5, 0, a.y + 0.5);
        r.group.userData.seed = [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 7);
        r.group.userData.npc = !isPlayer;
        rigs.set(id, r);
        shade(r.group);
        markPerson(r.group);
        measure(r.group);
        scene.add(r.group);
      }
      if (r.target.x !== a.x + 0.5 || r.target.z !== a.y + 0.5) {
        // measure the stepping pace from how often the tile changes (smoothed)
        const tNow = performance.now(), last = (r.group.userData.lastStepAt as number) ?? 0;
        const gap = (tNow - last) / 1000;
        if (last && gap > 0.08 && gap < 1.2) { const tilesPerSec = Math.hypot(a.x + 0.5 - r.target.x, a.y + 0.5 - r.target.z) / gap; r.group.userData.pace = ((r.group.userData.pace as number) ?? tilesPerSec) * 0.6 + tilesPerSec * 0.4; }
        r.group.userData.lastStepAt = tNow;
      }
      r.target.set(a.x + 0.5, 0, a.y + 0.5);
      return r;
    };

    // an electric classic scooter (user, Dec 18): a rounded step-through shell, a front apron, a round headlight, a seat,
    // two small wheels; built facing +z like the bodies, kept in the scene and carried under its rider each frame
    // look = "paint|engine|mods" (data/vehicles.ts): classic 150 paints, gas two-strokes get a chrome exhaust that smokes,
    // add-ons (chrome rack, windscreen, spare wheel, whitewall tires) are fitted at ORIGINAL PAINT
    const makeScooter = scooterModel;
    const camLead = { x: 0, z: 0, px: 0, pz: 0, ready: false };
    let cineS = 0, cineV = 0, cineT = 0, cineShot = 0; // a scene's strength, its speed, how long it has run, which path it glides
    const stillView = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
    const cineAt = { x: 0, z: 0, ready: false };
    const VIEW_PITCH = ((Number((window as unknown as { __pitch?: number }).__pitch) || 45) * Math.PI) / 180;
    const fxRef = { pool: [] as THREE.Mesh[], live: [] as Array<{ m: THREE.Mesh; vx: number; vy: number; vz: number; life: number; t: number; g?: number }>, prev: new Map<string, string>(), warped: new Map<string, { x: number; z: number; at: number }>() };
    const SPARK_MAT = mat(0xffd34a, 0xffe58a, 5), STATIC_CYAN = mat(0xa8ecff, 0xd8f8ff, 7), STATIC_MAG = mat(0xffe39a, 0xfff2c8, 7);
    // what is in the striking hand, drawn in the hand: a knife, a bat, a pipe or a crowbar. Out of a fight it hangs beside the leg
    const holdArm = (r: Rig, arm: string | undefined, fighting: boolean) => {
      const u = r.group.userData;
      if (u.arm !== arm) {
        if (u.armMesh) r.elbowR.remove(u.armMesh as THREE.Object3D);
        u.arm = arm; u.armMesh = undefined;
        if (arm) {
          const g = new THREE.Group(), grip = mat(0x2a1c12), steel = mat(0xc8d2dc, 0x8fa4b8, 0.7), wood = mat(0xc08a4a, 0x7a4a1c, 0.35), iron = mat(0x9aa4ae, 0x56636e, 0.45), red = mat(0xc23a2a, 0x7a1a10, 0.5);
          const add = (rad: number, r2: number, len: number, z: number, m2: THREE.Material) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(rad, r2, len, 10), m2); c.rotation.x = Math.PI / 2; c.position.z = z; g.add(c); };
          // true to the body (user, Dec 22: "make weapons proportioned to player"): a person stands about 2.05 units for 1.75 m,
          // so M is a meter. Lengths are the real ones; thickness is a touch over so it still reads from above
          const M = 1.17;
          // from the butt end behind the fist to the tip: a 30 cm knife, an 84 cm bat, a 60 cm pipe, a 60 cm crowbar
          if (arm === "knife") {
            const h = box(0.026 * M, 0.034 * M, 0.12 * M, grip); h.position.z = 0.0;
            const gd = box(0.03 * M, 0.06 * M, 0.014 * M, iron); gd.position.z = 0.065 * M;
            const b = box(0.014 * M, 0.036 * M, 0.17 * M, steel); b.position.z = 0.155 * M;
            g.add(h, gd, b);
          } else if (arm === "bat") {
            add(0.028 * M, 0.028 * M, 0.02 * M, -0.09 * M, wood); // knob
            add(0.017 * M, 0.017 * M, 0.26 * M, 0.04 * M, grip);
            add(0.034 * M, 0.017 * M, 0.3 * M, 0.32 * M, wood); // the taper
            add(0.036 * M, 0.034 * M, 0.27 * M, 0.605 * M, wood); // the barrel
          } else if (arm === "pistol") {
            const sl = box(0.04 * M, 0.05 * M, 0.21 * M, iron); sl.position.set(0, 0.03 * M, 0.07 * M);
            const gr = box(0.036 * M, 0.11 * M, 0.05 * M, grip); gr.position.set(0, -0.035 * M, -0.01 * M); g.add(sl, gr);
          } else if (arm === "pipe") { add(0.02 * M, 0.02 * M, 0.57 * M, 0.2 * M, iron); add(0.029 * M, 0.029 * M, 0.05 * M, 0.485 * M, iron); }
          else { add(0.016 * M, 0.016 * M, 0.56 * M, 0.2 * M, red); const hk = box(0.028 * M, 0.085 * M, 0.028 * M, red); hk.position.set(0, 0.035 * M, 0.48 * M); g.add(hk); }
          g.position.set(0, -0.355, 0.02); g.rotation.x = 1.4; // held in the fist, not below it
          r.elbowR.add(g); shade(g); markPerson(g); u.armMesh = g;
        }
      }
      const g = u.armMesh as THREE.Object3D | undefined;
      if (g && !fighting) g.rotation.x += (1.4 - g.rotation.x) * 0.2;
    };
    const animate = (r: Rig, dt: number, pose?: string, sneak?: boolean, hop = 0, knock = 0, fight = 0, punch = 0, dance?: string, gait: "walk" | "jog" | "tired" = "walk", rollT = 0, ride?: string, look?: number, form?: string) => {
      const pet = r.group.userData.pet as THREE.Group | undefined;
      if (pet) {
        // a trot while it moves (legs in diagonal pairs), a wagging tail, and nothing of the person's walk
        const moving = Math.hypot(r.target.x - r.group.position.x, r.target.z - r.group.position.z) > 0.03;
        const tt = performance.now() / 1000;
        (pet.userData.legs as THREE.Object3D[]).forEach((l, i) => { l.rotation.x = moving ? Math.sin(tt * 11 + (i === 0 || i === 3 ? 0 : Math.PI)) * 0.55 : 0; });
        (pet.userData.petTail as THREE.Object3D).rotation.y = Math.sin(tt * (moving ? 9 : 4) + r.phase) * 0.6;
        if (pet.userData.agent) { (pet.userData.petTail as THREE.Object3D).rotation.y = tt * 1.6 + r.phase; pet.position.y = Math.sin(tt * 1.8 + r.phase) * 0.05; }
        else pet.position.y = moving ? Math.abs(Math.sin(tt * 11)) * 0.02 : 0;
      }
      const tl = r.group.userData.tail as THREE.Object3D | undefined;
      if (tl) tl.rotation.y = Math.sin(performance.now() / 380 + r.phase) * 0.35;
      // each gait has its own stride (tiles per full two-step cycle) and swing: the legs move with the ground covered,
      // so feet never skate. A walk is short and even, a jog longer and bouncier, a tired shuffle short and slumped.
      // (user, Dec 17: "walking is stupid": stiff, skating, sluggish, odd turns; the @ansenjeo game as the target)
      // strides match a real step (a full two-step cycle is two of the body's own steps) so the feet plant, not skate
      // cadence first (user, Dec 17: "walking is ridiculous"): about two steps a second walking, under four jogging;
      // short strides at this pace made the legs scissor five or six times a second
      const G0 = sneak ? { stride: 1.8, sw: 0.32, arm: 0.35, bob: 0.015, lean: 0.5, slump: 0, knee: 1.0 }
        : gait === "jog" ? { stride: 3.4, sw: 0.6, arm: 0.85, bob: 0.05, lean: 0.12, slump: 0, knee: 1.7 }
        : gait === "tired" ? { stride: 2.2, sw: 0.33, arm: 0.28, bob: 0.018, lean: 0.03, slump: 0.07, knee: 0.9 }
        : { stride: 2.7, sw: 0.42, arm: 0.45, bob: 0.03, lean: 0.0, slump: 0, knee: 1.05 };
      // everyone carries themselves a little differently (user, Dec 18: "they all walk very hunched over, there needs to
      // be variation"): upright or a touch back, longer or shorter strides, bigger or smaller arm swing, more or less bounce
      const V = (r.group.userData.vary as { lean: number; stride: number; arm: number; bob: number; head: number } | undefined) ?? (() => {
        const seed = (r.group.userData.seed as number) ?? Math.random() * 1000;
        const h = (k: number) => { const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); };
        const v = { lean: (h(1) - 0.6) * 0.1, stride: 0.88 + h(2) * 0.24, arm: 0.75 + h(3) * 0.5, bob: 0.6 + h(4) * 0.8, head: (h(5) - 0.65) * 0.12 };
        r.group.userData.vary = v;
        return v;
      })();
      const G = sneak ? G0 : { ...G0, stride: G0.stride * V.stride, sw: G0.sw * V.stride, arm: G0.arm * V.arm, bob: G0.bob * V.bob, lean: G0.lean + V.lean };
      const sitting = pose === "sit";
      // knocked down: flat on the floor; hurt: a flinch back
      const tipTo = pose === "down" ? -Math.PI / 2 : 0;
      r.group.rotation.order = "YXZ"; // the tumble turns about the body's own side-to-side axis, whichever way it faces
      r.group.rotation.x += (tipTo - r.group.rotation.x) * Math.min(1, dt * 8);
      // a dodge roll (Dec 18): one full forward tumble, tucked low, the body lifted off the floor at the middle of it
      if (rollT > 0 && rollT < 1) r.group.rotation.x = -Math.PI * 2 * rollT;
      else if (Math.abs(r.group.rotation.x) > Math.PI) r.group.rotation.x = 0;
      if (pose === "down") { r.group.position.y = 0.25; return; }
      if (pose === "hurt") { r.torso.rotation.x = -0.45; r.head.rotation.x = -0.3; }
      const kneeling = pose === "kneel" || (rollT > 0 && rollT < 1);
      const p = r.group.position;
      // distance on the floor only: a tired slump or a sneak crouch lowers the body, and counting that height kept
      // people "arriving" forever, legs walking in place while they stood still
      const d = r.target.clone().sub(p); d.y = 0;
      let dist = d.length();
      if (dist <= 0.05) { p.x = r.target.x; p.z = r.target.z; dist = 0; } // close enough: stand on the spot
      if (dist > 0.01) {
        // glide, don't hop: follow the sim at about its own pace so the body keeps moving between tiles (no stop-start),
        // and turn smoothly toward where it is heading
        // move at the pace the sim is stepping (tiles per second, measured between target changes), so the body
        // travels at an even speed instead of lunging to each tile and stopping; catch up only if it falls behind
        const pace = Math.max(1.2, (r.group.userData.pace as number) ?? 3); // never a slow creep that reads as walking in place
        // speed follows the lag smoothly (user, Dec 18: "walking still stutters"): about half a tile behind it runs at
        // the sim's own pace, a little faster when further behind, a little slower as it closes in. The old steps
        // (1x, then 1.25x past a tile, then 2x) made the body surge and brake every tile.
        const speed = Math.min(12, pace * Math.max(0.55, Math.min(2.5, 0.6 + 0.8 * dist)));
        const step = Math.min(dist, dt * speed);
        p.add(d.multiplyScalar(step / dist));
        const want = fight > 0 && look !== undefined ? look : Math.atan2(r.target.x - p.x || d.x, r.target.z - p.z || d.z);
        let dr = want - r.group.rotation.y;
        dr = Math.atan2(Math.sin(dr), Math.cos(dr));
        // turn smoothly into a new heading, and not at all on the last sliver of a tile (that made bodies twitch)
        // people other than you turn a little slower and ease out of it, like someone deciding where to go (AUTOPILOT 5)
        if (dist > 0.12) r.group.rotation.y += dr * Math.min(1, dt * (r.group.userData.npc ? 4.2 : ride ? 5 : 7.5));
        r.group.userData.turn = dr;
        // the legs turn over with the distance actually covered this frame (no gliding)
        r.phase += (step / G.stride) * Math.PI * 2;
      } else {
        // standing still, a body turns to what it faces (until Dec 22 it only ever turned while walking, so nobody really
        // looked at you when you talked, and fighters could stand side by side staring past each other)
        if (look !== undefined && pose !== "sit" && !dance && !ride) {
          let dl = look - r.group.rotation.y; dl = Math.atan2(Math.sin(dl), Math.cos(dl));
          if (Math.abs(dl) > 0.01) r.group.rotation.y += dl * (1 - Math.exp(-dt * (fight > 0 ? 9 : 5)));
        }
        // stopping: settle the stride to the nearest feet-together point. (Shrinking the phase toward zero spun the
        // legs back through every step it had taken, so people walked in place after they stopped.)
        const rest = Math.round(r.phase / Math.PI) * Math.PI;
        r.phase += (rest - r.phase) * Math.min(1, dt * 8);
      }
      // on a scooter: seated over it, the scooter carried along under you and banked into each turn
      {
        let sc = r.group.userData.scooter as THREE.Group | undefined;
        if (ride && (!sc || sc.userData.color !== ride)) { if (sc) scene.remove(sc); sc = makeScooter(ride); scene.add(sc); r.group.userData.scooter = sc; }
        const moving0 = dist > 0.01;
        const bankTo = ride && moving0 ? Math.max(-0.32, Math.min(0.32, -((r.group.userData.turn as number) ?? 0) * 0.9)) : 0;
        r.group.rotation.z += (bankTo - r.group.rotation.z) * Math.min(1, dt * 6);
        if (sc) {
          sc.visible = !!ride;
          const puffs = sc.userData.puffs as THREE.Mesh[] | undefined;
          if (puffs) for (const pf of puffs) {
            // two-stroke smoke: little blue-gray puffs out of the pipe, drifting back and up, thinning out
            let t0 = (pf.userData.t as number) + dt * (moving0 ? 1.6 : 0.7); if (t0 > 1) t0 -= 1; pf.userData.t = t0;
            pf.position.set(0.2 + t0 * 0.1, 0.22 + t0 * 0.5, -0.8 - t0 * 0.6); pf.scale.setScalar(0.6 + t0 * 2.2);
            (pf.material as THREE.MeshBasicMaterial).opacity = ride ? (1 - t0) * 0.35 : 0;
          }
          if (ride) { const hy = r.group.rotation.y; sc.position.set(p.x + Math.sin(hy) * 0.25, 0, p.z + Math.cos(hy) * 0.25); sc.rotation.set(0, r.group.rotation.y, r.group.rotation.z, "YXZ"); }
        }
        if (ride) {
          if (r.glb) { r.glb.mixer.update(0); r.group.scale.y += (0.8 - r.group.scale.y) * Math.min(1, dt * 10); p.y = 0.42; return; }
          r.legL.rotation.x = r.legR.rotation.x = -1.3; r.kneeL.rotation.x = r.kneeR.rotation.x = 1.2;
          r.armL.rotation.set(-1.15, 0, -0.12); r.armR.rotation.set(-1.15, 0, 0.12); r.elbowL.rotation.x = r.elbowR.rotation.x = -0.25;
          r.torso.rotation.set(0.12, 0, 0); r.head.rotation.x = 0.05;
          p.y = 0.3;
          return;
        }
      }
      if (r.glb) {
        const g0 = r.glb;
        const want = dist > 0.01 ? (dist > 1.4 && g0.actions.run ? "run" : "walk") : "idle";
        const g = r.glb;
        if (want !== g.cur && g.actions[want]) { g.actions[want].reset().play(); g.actions[g.cur]?.crossFadeTo(g.actions[want], 0.25, false); g.cur = want; }
        g.mixer.update(dt);
        // the model's own clips hold the arms out like a scarecrow: let them hang loose at the sides and swing against the stride
        {
          const sw = dist > 0.01 ? Math.sin(r.phase) * (want === "run" ? 0.9 : 0.5) : 0;
          const breathe = Math.sin(performance.now() / 1000 * 1.6 + r.phase) * 0.03;
          if (g.armL) g.armL.rotation.set(0, sw, -1.38 + breathe);
          if (g.armR) g.armR.rotation.set(0, sw, 1.38 - breathe);
          if (fight > 0 && g.armR && g.armL) {
            // guard up, and the same wind-up / snap / recover swing as everyone else
            const ph = punch > 0 ? 1 - punch / 36 : 0;
            const pu = punch <= 0 ? 0 : ph < 0.3 ? -(ph / 0.3) * 0.7 : ph < 0.45 ? -0.7 + ((ph - 0.3) / 0.15) * 1.9 : 1.2 * (1 - (ph - 0.45) / 0.55);
            g.armL.rotation.set(-0.9, 0, -0.5);
            g.armR.rotation.set(-0.6 - Math.max(0, pu) * 0.9 + Math.min(0, pu) * 0.4, 0, 0.5 - Math.max(0, pu) * 0.4);
            r.group.rotation.y += 0;
          }
        }
        // no seated or crouched clips on the hero yet: lower the whole figure so sitting and sneaking read
        const squash = sitting ? 0.72 : kneeling ? 0.8 : sneak ? 0.88 : 1;
        r.group.scale.y += (squash - r.group.scale.y) * Math.min(1, dt * 10);
        p.y = hop > 0 ? Math.sin(hop * Math.PI) * 0.7 : 0;
        return;
      }
      // natural gait: hips swing, knees and elbows bend, torso counter-twists, small bob and lean; idle breathes and looks about
      const moving = dist > 0.01;
      if (sitting) {
        // seated: thighs forward, shins down, hands in the lap, hips at seat height
        r.legL.rotation.x = r.legR.rotation.x = -1.45;
        r.kneeL.rotation.x = r.kneeR.rotation.x = 1.45;
        // upper arms hang close to the body, forearms rest along the thighs (not held out in front), hands near the knees
        const tS = performance.now() / 1000;
        r.armL.rotation.set(-0.28, 0, -0.1); r.armR.rotation.set(-0.28, 0, 0.1);
        r.elbowL.rotation.x = r.elbowR.rotation.x = -0.8;
        // a relaxed sit: a little slouch, slow breathing, now and then a glance around
        r.torso.rotation.set(0.12, 0, 0);
        r.torso.scale.y = 1 + Math.sin(tS * 1.4 + p.x) * 0.006;
        r.head.rotation.x = 0.08;
        r.head.rotation.y = Math.sin(tS * 0.35 + p.x) * 0.25;
        p.y = -0.3; // hips on the seat cushion, not sunk through it
        return;
      }
      if (kneeling) {
        // one knee on the ground, the other foot forward, body bent a little
        r.legL.rotation.x = -1.35; r.kneeL.rotation.x = 1.35;
        r.legR.rotation.x = 0.35; r.kneeR.rotation.x = 1.9;
        r.armL.rotation.x = -0.6; r.armR.rotation.x = -0.3;
        r.elbowL.rotation.x = r.elbowR.rotation.x = -0.5;
        r.torso.rotation.set(0.3, 0, 0);
        p.y = -0.38;
        return;
      }
      if (fight > 0) {
        // fighting stance, slow and deliberate: feet apart, knees bent, guard up, a heavy breath; a punch drives the lead fist
        const t2 = performance.now() / 1000;
        // a real swing: wind up (arm and shoulders back), snap through, then recover; the body leans into it
        const ph = punch > 0 ? 1 - punch / 36 : 0;
        const pu = punch <= 0 ? 0 : ph < 0.3 ? -(ph / 0.3) * 0.7 : ph < 0.45 ? -0.7 + ((ph - 0.3) / 0.15) * 1.9 : 1.2 * (1 - (ph - 0.45) / 0.55);
        // a low, coiled stance (user, Dec 22, the Corruptus clip: "we need movement and stances like these"): side on, weight
        // over bent knees, shoulders rolled forward, chin tucked behind the lead hand. Every joint eases into place, so the
        // body settles, bobs, drives and recovers instead of snapping between poses
        const e = 1 - Math.exp(-dt * (punch > 0 ? 26 : 11));
        const to = (o: { rotation: THREE.Euler }, x: number, y = 0, z = 0) => { o.rotation.x += (x - o.rotation.x) * e; o.rotation.y += (y - o.rotation.y) * e; o.rotation.z += (z - o.rotation.z) * e; };
        const out = Math.max(0, pu), back = Math.max(0, -pu);
        const bob = Math.sin(t2 * 2.6 + r.phase * 0.3), sway = Math.sin(t2 * 1.3);
        // circling: short quick shuffles from the hips, never a stroll, the feet staying apart
        const step = moving ? Math.sin(r.phase * 1.6) * 0.32 : 0;
        const w = r.group.userData.arm as string | undefined, wm = r.group.userData.armMesh as THREE.Object3D | undefined;
        const heavy = w === "bat" || w === "pipe" || w === "crowbar";
        // about one person in three leads with the other hand; whoever holds something leads the way the weapon wants
        const south = !w && !!r.group.userData.npc && ((r.group.userData.seed as number) ?? 0) % 3 === 0;
        const m = south ? -1 : 1;
        const [fA, bA, fE, bE, fL, bL, fK, bK] = south ? [r.armR, r.armL, r.elbowR, r.elbowL, r.legR, r.legL, r.kneeR, r.kneeL] : [r.armL, r.armR, r.elbowL, r.elbowR, r.legL, r.legR, r.kneeL, r.kneeR];
        let low = -0.09 - out * 0.03 + bob * 0.015; // knees soft, feet planted under the body: a boxer, not a split
        if (form === "spent") {
          // out of breath: bent over with the hands on the knees, the back heaving
          const heave = Math.sin(t2 * 5.2);
          to(fL, -0.75, 0, 0.14 * m); to(bL, -0.55, 0, -0.18 * m); to(fK, 0.85); to(bK, 0.75);
          to(r.armL, -0.95, 0, 0.12); to(r.armR, -0.95, 0, -0.12); to(r.elbowL, -0.25); to(r.elbowR, -0.25);
          to(r.torso, 0.85 + heave * 0.06, 0, 0); to(r.head, -0.35 + heave * 0.05, 0, 0);
          low = -0.2;
        } else if (form === "duck") {
          // slipping a blow: dropped low and rolled off the line, hands still up
          to(fL, -1.25, 0, 0.3 * m); to(bL, -0.1, 0, -0.45 * m); to(fK, 1.6); to(bK, 1.35);
          to(r.armL, -1.2, 0, -0.2); to(r.armR, -1.2, 0, 0.2); to(r.elbowL, -2.1); to(r.elbowR, -2.1);
          to(r.torso, 0.7, -0.5 * m, 0.5 * m); to(r.head, -0.35, 0.3 * m, -0.2 * m);
          low = -0.42;
        } else if (form === "guard" && punch <= 0) {
          // guard up: both forearms a wall in front of the face, weight back, braced
          to(fL, -0.44 + step, 0, 0.12 * m); to(bL, 0.18 - step, 0, -0.16 * m); to(fK, 0.6); to(bK, 0.5);
          to(r.armL, -1.3, 0, -0.2); to(r.armR, -1.3, 0, 0.2); to(r.elbowL, -2.15); to(r.elbowR, -2.15);
          to(r.torso, 0.3 + bob * 0.02, -0.25 * m, 0); to(r.head, 0.02, 0.2 * m, 0);
          if (wm) wm.rotation.x += (0.2 - wm.rotation.x) * e;
          low = -0.12;
        } else if (heavy) {
          // bat, pipe or crowbar: both hands, cocked over the back shoulder; the whole trunk whips it round and through
          to(r.legL, -0.42 - out * 0.22 + step, 0, 0.14); to(r.legR, 0.2 + out * 0.16 - step, 0, -0.18);
          to(r.kneeL, 0.5 + out * 0.1); to(r.kneeR, 0.4 - out * 0.2);
          to(r.armR, -1.25 - back * 0.35, 0, 0.18 - out * 0.5); to(r.elbowR, -1.85 + out * 1.6 - back * 0.2);
          to(r.armL, -1.3 - back * 0.2, 0, -0.75 + out * 0.45); to(r.elbowL, -1.75 + out * 1.3);
          to(r.torso, 0.22 + out * 0.32, -0.85 - back * 0.45 + out * 1.6, -0.08 + sway * 0.03); to(r.head, -0.1, 0.75 + back * 0.3 - out * 1.2, 0);
          if (wm) wm.rotation.x += (0.35 + out * 0.95 - wm.rotation.x) * e;
        } else if (w === "knife") {
          // knife: blade hand forward and low, the free arm up as a shield; a long lunge behind the thrust
          to(r.legR, -0.5 - out * 0.3 + step, 0, -0.1); to(r.legL, 0.22 + out * 0.22 - step, 0, 0.14);
          to(r.kneeR, 0.62 + out * 0.1); to(r.kneeL, 0.42 - out * 0.26);
          to(r.armR, -0.62 - out * 0.95 + back * 0.6, 0, 0.1); to(r.elbowR, -1.15 + out * 1.05 - back * 0.5);
          to(r.armL, -1.05 + out * 0.5, 0, -0.35); to(r.elbowL, -1.6);
          to(r.torso, 0.24 + out * 0.2, 0.5 - back * 0.4 + out * 0.2, sway * 0.04); to(r.head, -0.22, -0.42, 0);
          if (wm) wm.rotation.x += (1.3 - wm.rotation.x) * e;
          low = -0.11 - out * 0.05 + bob * 0.015;
        } else {
          to(fL, -0.46 - out * 0.2 + step, 0, 0.1 * m); to(bL, 0.2 + out * 0.16 - step, 0, -0.14 * m);
          to(fK, 0.56 + out * 0.08 + bob * 0.05); to(bK, 0.42 - out * 0.22 + bob * 0.05);
          to(fA, -0.95 - out * 0.55 + back * 0.5, 0, -0.18 * m); to(bA, -0.5 - back * 0.3 + sway * 0.05, 0, 0.2 * m);
          to(fE, -1.45 + out * 1.35 - back * 0.4); to(bE, -2.0);
          to(r.torso, 0.2 + out * 0.16 - back * 0.08, (-0.5 + pu * 0.75) * m, sway * 0.03);
          to(r.head, -0.06, (0.48 - pu * 0.55) * m, 0);
        }
        r.torso.scale.y = 1 + Math.sin(t2 * 2.2) * 0.012;
        p.y += (low - p.y) * e;
        return;
      }
      if (knock > 0) {
        // right fist up at the door, three raps
        r.armR.rotation.x = -1.5 + Math.sin(knock * 0.55) * 0.35;
        r.elbowR.rotation.x = -1.1 + Math.sin(knock * 0.55) * 0.3;
        r.armL.rotation.x = 0.1; r.legL.rotation.x = r.legR.rotation.x = 0;
        r.kneeL.rotation.x = r.kneeR.rotation.x = 0.06;
        r.torso.rotation.set(0.08, 0, 0);
        p.y = 0;
        return;
      }
      const k = Math.sin(r.phase);
      const c = Math.cos(r.phase);
      // a business walk (Wall Street at 9 a.m.): upright, an efficient stride, arms close and swinging from the shoulder
      // with the forearm lagging, shoulders countering the hips, a soft double bob per stride, the head held level
      const sw = moving ? G.sw : 0;
      const carry = (r.group.userData.carry as number) ?? 1;
      const t = performance.now() / 1000;
      // reset anything a dance or stance bent sideways, then relax: loose arms, weight shifting from foot to foot
      r.armL.rotation.z = 0.035; r.armR.rotation.z = -0.035; r.legL.rotation.z = r.legR.rotation.z = 0; r.head.rotation.z = 0;
      const shift = moving ? 0 : Math.sin(t * 0.7 + r.phase);
      r.legL.rotation.x = k * sw;
      r.legR.rotation.x = -k * sw;
      const crouch = sneak ? 0.8 : 0;
      // the knee folds only while that leg swings through, then straightens for the heel strike
      // the knee folds while that leg swings forward (hip moving forward) and is nearly straight at the heel strike,
      // with a small give as the weight lands: a real gait instead of scissor legs
      // a real knee curve (user, Dec 18: "they walk like they're sliding with straight legs"): the swinging leg folds
      // deep, about 60 degrees at mid-swing, so the foot clears the floor; after the heel strikes the knee gives about
      // 15 degrees as it takes the weight, then straightens through push-off
      const swingL = Math.max(0, c), swingR = Math.max(0, -c);
      r.kneeL.rotation.x = 0.06 + crouch + (moving ? G.knee * Math.pow(swingL, 1.3) + 0.26 * Math.max(0, -c) * Math.max(0, k) : 0);
      r.kneeR.rotation.x = 0.06 + crouch + (moving ? G.knee * Math.pow(swingR, 1.3) + 0.26 * Math.max(0, c) * Math.max(0, -k) : 0);
      const lag = Math.sin(r.phase - 0.45);
      r.armL.rotation.x = -k * sw * G.arm + (moving ? 0 : 0.02 * shift) - (gait === "jog" && moving ? 0.2 : 0);
      r.armR.rotation.x = k * sw * G.arm * carry - (moving ? 0 : 0.02 * shift) - (gait === "jog" && moving ? 0.2 : 0);
      // jogging bends the elbows to about 90 degrees
      const jogBend = gait === "jog" && moving ? 1.0 : 0;
      r.elbowL.rotation.x = -(0.14 + jogBend + (moving ? 0.22 * Math.max(0, lag) : 0));
      r.elbowR.rotation.x = -(0.14 + jogBend + (moving ? 0.22 * Math.max(0, -lag) : 0)) - (carry < 1 ? 0.3 : 0);
      r.torso.rotation.y = moving ? -k * 0.07 : 0;
      r.torso.rotation.z = moving ? k * 0.012 : 0.01 + shift * 0.015;
      r.torso.rotation.x = sneak ? 0.55 : moving ? G.lean + G.slump : G.slump * 0.7 + V.lean * 0.5;
      r.torso.scale.y = 1 + Math.sin(t * 1.6 + r.phase) * 0.006;
      // the head stays level and forward while walking (eyes on the destination); idle, a slow look around
      r.head.rotation.y = moving ? -r.torso.rotation.y * 0.8 : Math.sin(t * 0.5 + p.x) * 0.22;
      // tired: the head hangs a little
      r.head.rotation.x = (moving ? -0.03 : 0) + G.slump * 0.8 + (sneak ? 0 : V.head);
      if (hop > 0) {
        // airborne: tuck knees, arms up, a little lean
        const a = Math.sin(hop * Math.PI);
        r.kneeL.rotation.x = r.kneeR.rotation.x = 0.9 * a;
        r.legL.rotation.x = -0.5 * a; r.legR.rotation.x = -0.2 * a;
        r.armL.rotation.x = r.armR.rotation.x = -2.1 * a;
        p.y = a * 0.7;
        return;
      }
      // two bobs a cycle, lowest as each foot lands: the body rides up and down over the planted leg
      p.y = sneak ? -0.3 + Math.abs(Math.cos(r.phase)) * G.bob : moving ? Math.abs(Math.cos(r.phase)) * G.bob - G.slump * 0.15 : -G.slump * 0.1;
      // a weary worker late in a long shift stops to stretch (arms up and back) or rub the back of the neck
      if ((dance === "stretch" || dance === "neck") && !moving) {
        const td = performance.now() / 1000, s = Math.sin(td * 1.3);
        if (dance === "stretch") {
          r.armL.rotation.x = r.armR.rotation.x = -2.9 + s * 0.15;
          r.armL.rotation.z = 0.25; r.armR.rotation.z = -0.25;
          r.elbowL.rotation.x = r.elbowR.rotation.x = -0.25;
          r.torso.rotation.x = -0.12 + s * 0.04; r.head.rotation.x = -0.25;
        } else {
          r.armR.rotation.x = -2.5; r.armR.rotation.z = -0.35; r.elbowR.rotation.x = -1.9 + s * 0.25;
          r.head.rotation.x = 0.25; r.head.rotation.z = s * 0.18;
        }
        dance = undefined;
      }
      if (dance && !moving) {
        const td = performance.now() / 1000;
        const beat = dance === "sway" ? 1.1 : dance === "twist" ? 3.0 : 2.2;
        const s = Math.sin(td * beat * Math.PI), c2 = Math.cos(td * beat * Math.PI);
        if (dance === "shuffle") {
          r.legL.rotation.x = s * 0.5; r.legR.rotation.x = -s * 0.5;
          r.kneeL.rotation.x = 0.3 + Math.max(0, s) * 0.6; r.kneeR.rotation.x = 0.3 + Math.max(0, -s) * 0.6;
          r.armL.rotation.x = -s * 0.9; r.armR.rotation.x = s * 0.9;
          r.elbowL.rotation.x = r.elbowR.rotation.x = -1.0;
          r.torso.rotation.y = s * 0.3; r.torso.rotation.z = c2 * 0.08;
          p.y = Math.abs(s) * 0.07;
        } else if (dance === "sway") {
          r.legL.rotation.z = s * 0.12; r.legR.rotation.z = s * 0.12;
          r.kneeL.rotation.x = r.kneeR.rotation.x = 0.2 + Math.abs(s) * 0.2;
          r.armL.rotation.x = -2.4 + s * 0.4; r.armR.rotation.x = -2.4 - s * 0.4;
          r.elbowL.rotation.x = r.elbowR.rotation.x = -0.3;
          r.torso.rotation.z = s * 0.2; r.head.rotation.z = -s * 0.15;
          p.y = Math.abs(c2) * 0.03;
        } else {
          r.legL.rotation.x = 0.2; r.legR.rotation.x = -0.2;
          r.kneeL.rotation.x = r.kneeR.rotation.x = 0.5 + Math.abs(s) * 0.3;
          r.armL.rotation.x = -1.2; r.armR.rotation.x = -1.2;
          r.armL.rotation.z = 0.5 + c2 * 0.3; r.armR.rotation.z = -0.5 - c2 * 0.3;
          r.elbowL.rotation.x = r.elbowR.rotation.x = -0.8;
          r.torso.rotation.y = s * 0.7; r.head.rotation.y = -s * 0.4;
          p.y = -0.08 + Math.abs(c2) * 0.05;
        }
      }
    };

    // ---- input ----
    const ray = new THREE.Raycaster();
    const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
    const pointers = new Map<number, { x: number; y: number }>();
    // touch: walk on a clean tap (lifted quickly, barely moved), so swipes, holds and two-finger turns never send you off
    let tapStart: { x: number; y: number; t: number } | null = null;
    const walkTo = (cx: number, cy: number) => {
      const r = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = new THREE.Vector3();
      if (ray.ray.intersectPlane(ground, hit)) propsRef.current.onTapToWalk({ x: Math.floor(hit.x), y: Math.floor(hit.z) });
    };
    const onDown = (e: PointerEvent) => {
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size !== 1) { tapStart = null; return; }
      if (e.pointerType !== "mouse") { tapStart = { x: e.clientX, y: e.clientY, t: Date.now() }; return; }
      const r = renderer.domElement.getBoundingClientRect();
      const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = new THREE.Vector3();
      if (ray.ray.intersectPlane(ground, hit)) propsRef.current.onTapToWalk({ x: Math.floor(hit.x), y: Math.floor(hit.z) });
    };
    const onUp = (e: PointerEvent) => {
      pointers.delete(e.pointerId);
      if (tapStart && e.pointerType !== "mouse" && Date.now() - tapStart.t < 300 && Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y) < 14) walkTo(e.clientX, e.clientY);
      tapStart = null;
    };
    const el = renderer.domElement;
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointercancel", onUp);

    // the lit scene's size comes from the quality setting; on AUTO it steps down further if the frame rate stays low
    let qScale = qNow().scale;
    let qSeen = getQuality().v;
    // a change in SETTINGS > GRAPHICS applies at once: size, sharpness, lights and shadow detail
    const applyQuality = () => {
      const q = qNow();
      qScale = q.scale; liveLights = q.lights; lightsDirty = true;
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pr));
      if (keyLight.shadow.mapSize.x !== q.shadow) { keyLight.shadow.mapSize.set(q.shadow, q.shadow); keyLight.shadow.map?.dispose(); keyLight.shadow.map = null as unknown as THREE.WebGLRenderTarget; }
      resize();
    };
    let slowChecks = 0;
    let cellZoom = 1;
    const resize = () => {
      const w = host.clientWidth || 1;
      const h = host.clientHeight || 1;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = `${w}px`;
      renderer.domElement.style.height = `${h}px`;
      const pr = renderer.getPixelRatio();
      // the lit scene only needs about one sample per letter cell, so it renders at half size: the big speed-up
      target.setSize(Math.max(2, Math.floor(w * qScale)), Math.max(2, Math.floor(h * qScale)));
      shader.uniforms.res.value.set(w * pr, h * pr);
      shader.uniforms.paint.value = getPaintMix();
      // AUTO trims the extra detail as it steps the scene down, so action stays smooth on any device
      shader.uniforms.detail.value = getQuality().q === "low" ? 0 : getQuality().q === "medium" ? 0.6 : getQuality().q === "high" ? 1 : qScale >= 0.44 ? 1 : qScale >= 0.34 ? 0.6 : 0;
      shader.uniforms.cell.value = CELL * pr * cellZoom * (getLook().clean ? HIFI_CELL : 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    let raf = 0;
    let last = performance.now();
    let yaw = (propsRef.current.viewQuarter ?? 0) * (Math.PI / 2);
    // the camera's center eases between the player and whatever it is sent to watch
    const camC = new THREE.Vector3();
    let camReady = false;
    let fpsFrames = 0, fpsAt = performance.now(), liftAt = 0;
    let zoomS = Math.max(0.3, propsRef.current.zoom ?? 1);
    let arrive = 0.5; // a wide establishing shot when you arrive on a floor, easing in over a few seconds
    const loop = (now: number) => {
      if (propsRef.current.hold) { raf = requestAnimationFrame(loop); fpsFrames = 0; fpsAt = now; return; } // a full-screen scene is up: rest
      fpsFrames++;
      if (now - fpsAt >= 500) {
        perf.fps = Math.round((fpsFrames * 1000) / (now - fpsAt)); fpsFrames = 0; fpsAt = now;
        // adaptive quality: four slow checks in a row (2 s under 30 fps, tab visible) drop the scene size a step, never back up mid-session
        if (getQuality().v !== qSeen) { qSeen = getQuality().v; applyQuality(); }
        if (!document.hidden && perf.fps < 45 && getQuality().q === "auto") slowChecks++; else slowChecks = 0;
        if (slowChecks >= 4 && qScale > 0.28) { qScale = Math.max(0.28, qScale - 0.06); slowChecks = 0; resize(); }
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (now - liftAt > 500) {
        liftAt = now;
        scene.traverse((o) => {
          const L = o.userData.lift as { car: CarId; cv: HTMLCanvasElement; tex: THREE.CanvasTexture; last: string } | undefined;
          if (!L) return;
          const st = (hasLive() && liveCar(L.car, liveNow())) || sweepAt(L.car, Date.now());
          const text = `${st.floorId}${st.moving ? (st.direction === "up" ? "▲" : "▼") : st.doorsOpen ? "◆" : "·"}`;
          if (text === L.last) return;
          L.last = text;
          const c2 = L.cv.getContext("2d")!;
          c2.clearRect(0, 0, 128, 64);
          c2.fillStyle = "#000"; c2.fillRect(0, 0, 128, 64);
          c2.fillStyle = "#ffb347"; c2.font = "bold 40px monospace"; c2.textAlign = "center"; c2.textBaseline = "middle";
          c2.fillText(text, 64, 34);
          L.tex.needsUpdate = true;
        });
      }
      const p = propsRef.current;
      // only when the props actually changed (a new snapshot list): this used to run every frame over thousands of
      // props, building strings and sets, which dropped frames on the smallest action (user, Dec 18: "fps drops")
      if (p.props !== lastPropsRef.props || p.fixtures !== lastPropsRef.fixtures) {
        lastPropsRef.props = p.props; lastPropsRef.fixtures = p.fixtures;
        syncProps([...(p.fixtures ?? []), ...(p.props ?? [])]);
      }
      const seen = new Set<string>(["__player"]);
      // seated people turn to face out of the seat (back to the backrest), so they sit on it, not inside it
      const seatTurn = (r: Rig, a: { x: number; y: number; pose?: string }) => {
        if (a.pose !== "sit") return;
        for (const m of propMeshes.values()) {
          const sk = String(m.userData.spriteKey ?? "");
          if (!/^(bench|chair|sofa)/.test(sk)) continue;
          if (Math.abs(m.position.x - (a.x + 0.5)) > 1.6 || Math.abs(m.position.z - (a.y + 0.5)) > 0.6) continue;
          r.group.rotation.y = m.rotation.y + (sk.endsWith("south") && sk.startsWith("sofa") ? Math.PI : 0);
          return;
        }
      };
      seatTurn(rigFor(p.player, true), p.player);
      for (const n of p.npcs ?? []) seatTurn(rigFor(n, false), n);
      animate(rigFor(p.player, true), dt, p.player.pose, p.player.sneak, p.player.hop, p.player.knock, p.player.fight, p.player.punch, p.player.dance, p.player.gait, p.player.roll ?? 0, p.player.ride, p.player.look, p.player.form);
      holdArm(rigFor(p.player, true), p.player.ride || p.player.crate ? undefined : p.player.arm, (p.player.fight ?? 0) > 0);
      {
        // the moving crew: a crate held out in front in both arms, elbows bent, carried at chest height
        const pr = rigFor(p.player, true);
        let crate = pr.group.userData.crate as THREE.Object3D | undefined;
        if (!crate && p.player.crate) {
          const c = new THREE.Group();
          c.add(box(0.62, 0.42, 0.46, mat(0x8a6a3a)));
          for (const dx of [-0.25, 0.25]) { const slat = box(0.04, 0.44, 0.48, mat(0x5a4222)); slat.position.x = dx; c.add(slat); }
          const label = box(0.3, 0.16, 0.01, mat(0xf2efe4, 0x2a2a20, 0.3)); label.position.set(0, 0.2, 0.235); c.add(label);
          c.position.set(0, 0.95, 0.42);
          pr.group.add(c); shade(c); crate = c; pr.group.userData.crate = c;
        }
        if (crate) crate.visible = !!p.player.crate && !p.player.ride;
        if (p.player.crate && !p.player.ride) {
          pr.armL.rotation.x = pr.armR.rotation.x = -0.75;
          pr.elbowL.rotation.x = pr.elbowR.rotation.x = -0.9;
          pr.armL.rotation.z = 0.18; pr.armR.rotation.z = -0.18;
        }
      }
      // anyone inside a private room you are not in is sealed off: no name tag or speech bubble leaks over the frosted box
      const sealedAt = (x: number, z: number) => {
        const me = propsRef.current.player;
        return (propsRef.current.privacyRects ?? []).some((q) => {
          const inR = (px: number, py: number) => px >= q.x0 - 0.5 && px <= q.x1 + 0.5 && py >= q.y0 - 0.5 && py <= q.y1 + 0.5;
          return inR(x, z) && !(me && inR(me.x, me.y));
        });
      };
      for (const n of p.npcs ?? []) {
        const r = rigFor(n, false);
        seen.add(n.id ?? `${n.kind}`);
        if (n.tag) {
          // name tags only over real players (CLAUDE.md: NPCs are known by their looks)
          let el = playerTags.get(n.id ?? "");
          if (!el) {
            el = document.createElement("div");
            el.style.cssText = "position:absolute;left:0;top:0;pointer-events:none;white-space:nowrap;font:700 11px ui-monospace,monospace;letter-spacing:.18em;color:#16e6ff;text-shadow:0 0 6px #000,0 0 3px #000;will-change:transform";
            host.appendChild(el); playerTags.set(n.id ?? "", el);
          }
          el.textContent = n.tag;
          tagV.set(r.group.position.x, 2.6, r.group.position.z).project(camera);
          el.style.display = tagV.z < 1 && !sealedAt(r.group.position.x, r.group.position.z) ? "block" : "none";
          el.style.transform = `translate(${((tagV.x + 1) / 2) * host.clientWidth}px, ${((1 - tagV.y) / 2) * host.clientHeight}px) translate(-50%,-100%)`;
        }
        // Toru dances at every stop, and copies the player's dance when they dance too
        animate(r, dt, n.pose, undefined, 0, 0, n.fight ?? 0, n.punch ?? 0, n.kind === "dancer" ? (p.player.dance ?? toruDance(Date.now())) : n.dance, n.gait, 0, n.ride, n.look, n.form);
        if (n.gun || r.group.userData.arm) holdArm(r, n.gun ? "pistol" : undefined, !!n.gun);
        if (n.gun && n.pose !== "down" && n.pose !== "hurt") {
          // both hands out along the line of fire
          r.armR.rotation.set(-1.5, 0, 0.16); r.armL.rotation.set(-1.45, 0, -0.34); r.elbowR.rotation.x = -0.05; r.elbowL.rotation.x = -0.25;
          const am = r.group.userData.armMesh as THREE.Object3D | undefined; if (am) am.rotation.x = 1.5;
        }
        // the red line while they take aim (the tell), and the white one of the shot itself
        let ln = r.group.userData.gunLine as THREE.Mesh | undefined;
        const at = n.shotAt ?? n.aimAt;
        if (at) {
          if (!ln) { ln = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); scene.add(ln); r.group.userData.gunLine = ln; }
          const x0 = r.group.position.x, z0 = r.group.position.z, x1 = at.x + 0.5, z1 = at.y + 0.5, len = Math.hypot(x1 - x0, z1 - z0) || 1;
          ln.position.set((x0 + x1) / 2, 1.42, (z0 + z1) / 2); ln.rotation.y = Math.atan2(x1 - x0, z1 - z0);
          const th = n.shotAt ? 0.09 : 0.035; ln.scale.set(th, th, len);
          const lm = ln.material as THREE.MeshBasicMaterial; lm.color.set(n.shotAt ? 0xfff0b0 : 0xff2a1c); lm.opacity = n.shotAt ? 0.95 : 0.45 + 0.35 * Math.sin(performance.now() / 45);
          ln.visible = true;
        } else if (ln) ln.visible = false;
      }
      {
        // the clip's fight feel (user, Dec 19: "we need this quality and movement"): every hit throws a burst of star
        // sparks off the body, and every swing leaves a pale arc in the air for a moment; small emissive pieces the
        // ASCII pass turns into bright letters, no lights
        const fx = fxRef;
        const burst = (r: Rig, big: boolean) => {
          const n = big ? 16 : 10;
          for (let i = 0; i < n; i++) {
            let m = fx.pool.pop();
            if (!m) { m = box(0.06, 0.06, 0.06, SPARK_MAT); scene.add(m); }
            m.material = SPARK_MAT;
            const a = Math.random() * Math.PI * 2, up = 0.6 + Math.random() * 1.6, sp = 1.6 + Math.random() * 2.4;
            m.visible = true;
            m.position.set(r.group.position.x, r.group.position.y + 1.05 + Math.random() * 0.3, r.group.position.z);
            m.scale.setScalar(big ? 1.4 : 1);
            fx.live.push({ m, vx: Math.cos(a) * sp, vy: up, vz: Math.sin(a) * sp, life: 0.45 + Math.random() * 0.2, t: 0 });
          }
        };
        // a player pulled to their office from the phone (user, Dec 22: "a portal jump", "like Star Trek"): a transporter
        // shimmer, a column of pale blue and gold sparkles that hang in the shape of a body, twinkle and fade out
        const portal = (x: number, z: number) => {
          for (let i = 0; i < 46; i++) {
            let m = fx.pool.pop();
            if (!m) { m = box(0.06, 0.06, 0.06, SPARK_MAT); scene.add(m); }
            m.material = i % 3 ? STATIC_CYAN : STATIC_MAG;
            const a = Math.random() * Math.PI * 2, rr = 0.08 + Math.random() * 0.32;
            m.visible = true;
            m.position.set(x + Math.cos(a) * rr, 0.05 + Math.random() * 1.9, z + Math.sin(a) * rr);
            m.scale.setScalar(0.5 + Math.random() * 0.7);
            fx.live.push({ m, vx: Math.cos(a + 1.6) * 0.15, vy: (Math.random() - 0.3) * 0.5, vz: Math.sin(a + 1.6) * 0.15, life: 1.1 + Math.random() * 0.9, t: 0, g: 0 });
          }
        };
        const arc = (r: Rig) => {
          let tr = r.group.userData.trail as THREE.Mesh | undefined;
          if (!tr) {
            tr = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.035, 4, 18, Math.PI * 0.9), new THREE.MeshBasicMaterial({ color: 0xf4f1ea, transparent: true, opacity: 0, depthWrite: false }));
            tr.rotation.set(Math.PI / 2, 0, Math.PI * 0.05); tr.position.set(0, 1.15, 0.15);
            r.group.add(tr); r.group.userData.trail = tr;
          }
          return tr;
        };
        const watch = (id: string, r: Rig, pose: string | undefined, punch: number) => {
          const prev = fx.prev.get(id);
          if ((pose === "hurt" || pose === "down") && prev !== "hurt" && prev !== "down") burst(r, pose === "down");
          fx.prev.set(id, pose ?? "");
          const ph = punch > 0 ? 1 - punch / 36 : 0;
          const o = punch > 0 && ph > 0.3 && ph < 0.75 ? (ph < 0.45 ? (ph - 0.3) / 0.15 : 1 - (ph - 0.45) / 0.3) * 0.85 : 0;
          if (o > 0 || r.group.userData.trail) { const tr = arc(r); (tr.material as THREE.MeshBasicMaterial).opacity = o; tr.visible = o > 0.01; }
        };
        watch("__player", rigFor(p.player, true), p.player.pose, p.player.punch ?? 0);
        for (const n of p.npcs ?? []) watch(n.id ?? n.kind ?? "", rigFor(n, false), n.pose, n.punch ?? 0);
        for (const n of p.npcs ?? []) {
          if (!n.warp || !n.id) continue;
          const r = rigFor(n, false), x = r.group.position.x, z = r.group.position.z, was = fx.warped.get(n.id), now = performance.now();
          if (!was || now - was.at > 5000 || Math.hypot(was.x - x, was.z - z) > 3) { portal(x, z); fx.warped.set(n.id, { x, z, at: now }); }
        }
        for (let i = fx.live.length - 1; i >= 0; i--) {
          const s = fx.live[i];
          s.t += dt; s.vy -= (s.g ?? 5.5) * dt;
          s.m.position.x += s.vx * dt; s.m.position.y = Math.max(0.03, s.m.position.y + s.vy * dt); s.m.position.z += s.vz * dt;
          if (s.g === undefined) { s.vx *= 0.92; s.vz *= 0.92; }
          s.m.scale.setScalar(Math.max(0.01, 1 - s.t / s.life) * 1.2 * (s.g !== undefined && Math.random() < 0.35 ? 0.15 : 1)); // the shimmer twinkles
          if (s.t >= s.life) { s.m.visible = false; fx.pool.push(s.m); fx.live.splice(i, 1); }
        }
      }
      for (const [id, r] of rigs) if (!seen.has(id)) { scene.remove(r.group); const sc = r.group.userData.scooter as THREE.Object3D | undefined; if (sc) scene.remove(sc); rigs.delete(id); }
      for (const [id, el] of playerTags) if (!seen.has(id)) { el.remove(); playerTags.delete(id); }
      {
        const nowS = Date.now();
        const live = new Set<string>();
        for (const [id, r] of rigs) {
          const key = id === "__player" ? "me" : id;
          const text = speechFor(key, nowS);
          if (!text) continue;
          live.add(id);
          let el = bubbles.get(id);
          if (!el) {
            el = document.createElement("div");
            el.style.cssText = "position:absolute;left:0;top:0;pointer-events:none;max-width:220px;padding:5px 8px;background:rgba(6,6,10,.88);border:1px solid #f5c542;border-radius:6px;font:600 12px/1.3 ui-monospace,monospace;color:#f5efe0;text-align:center;white-space:normal;word-break:break-word;will-change:transform;z-index:3";
            host.appendChild(el); bubbles.set(id, el);
          }
          if (el.textContent !== text) el.textContent = text;
          bubbleV.set(r.group.position.x, r.group.userData.npc && playerTags.has(id) ? 3.3 : 2.9, r.group.position.z).project(camera);
          el.style.display = bubbleV.z < 1 && !sealedAt(r.group.position.x, r.group.position.z) ? "block" : "none";
          el.style.transform = `translate(${((bubbleV.x + 1) / 2) * host.clientWidth}px, ${((1 - bubbleV.y) / 2) * host.clientHeight}px) translate(-50%,-100%)`;
        }
        for (const [id, el] of bubbles) if (!live.has(id)) { el.remove(); bubbles.delete(id); }
      }
      const pp = rigs.get("__player")!.group.position;
      playerLight.position.set(pp.x - Math.sin(yaw) * 1.1, 1.5, pp.z + Math.cos(yaw) * 1.1);
      // [FULL] a fight is lit like the @corruptus_game clip (user, Dec 22: "the shadows and art are dope too"): the room falls
      // away, a red light burns behind the other one and an orange one behind you, so both are cut out by color
      fightLit += ((p.cinema && p.cinema.strength >= 1 ? 1 : 0) - fightLit) * (1 - Math.exp(-dt * 1.6));
      {
        const dx = cineAt.x - pp.x, dz = cineAt.z - pp.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d, f = cineAt.ready ? fightLit : 0;
        fightDir.x = ux * 9 - uz * 5; fightDir.z = uz * 9 + ux * 5;
        neonA.position.set((pp.x - 6) * (1 - f) + (cineAt.x + ux * 2.4 - uz * 1.6) * f, 5 - 3 * f, (pp.z + 4) * (1 - f) + (cineAt.z + uz * 2.4 + ux * 1.6) * f);
        neonB.position.set((pp.x + 6) * (1 - f) + (pp.x - ux * 2.6 - uz * 1.4) * f, 5 - 2.6 * f, (pp.z - 4) * (1 - f) + (pp.z - uz * 2.6 + ux * 1.4) * f);
        neonA.color.setHex(0xff2fd0).lerp(FIGHT_RED, f); neonB.color.setHex(0x00e5ff).lerp(FIGHT_ORANGE, f);
      }
      if (bigFloor) placeSources(pp.x, pp.z, now);
      // fire barrels flicker: their lights breathe and the flames dance
      for (const l of sourcePool) if (l.userData.fire) l.intensity = l.userData.base * (0.7 + 0.3 * Math.sin(now / 90 + l.position.x) * Math.sin(now / 230 + l.position.z));
      for (const m of propMeshes.values()) {
        const fl = m.userData.flames as THREE.Group | undefined; if (fl) { fl.scale.y = 0.8 + 0.35 * Math.abs(Math.sin(now / 120 + m.position.x)); fl.rotation.y = now / 700; }
        // sparks climb, drift and wink out, then start again at the coals
        const sp = m.userData.sparks as THREE.Group | undefined;
        if (sp) for (const c of sp.children) { const t = ((now / 1000 + (c.userData.seed as number)) % 1.6) / 1.6; c.position.set(Math.sin((c.userData.seed as number) * 7 + t * 4) * 0.25 * t, 0.2 + t * 1.6, Math.cos((c.userData.seed as number) * 5 + t * 3) * 0.25 * t); c.visible = t < 0.9; }
      }
      {
        // the key light sits at the ceiling fixture nearest the player (fixtures every 10 tiles), so shadows fall away from it
        const fx = Math.round((pp.x - 5) / 10) * 10 + 5, fz = Math.round((pp.z - 5) / 10) * 10 + 5;
        // low enough that shadows stretch across the floor (user, Dec 17: light should shape the ASCII, shadows on people
        // and the floor as they walk by); eased so the shadows swing round as you pass under a fixture instead of snapping
        // the key light's direction is fixed for the whole floor (one slant from the ceiling, like the room's light), so
        // nobody walks around in their own spotlight; only its shadow window travels with the player
        void fx; void fz;
        // by day the key light is the sun (user, Dec 19: "mimic natural sun light in the day time and night time in the
        // opposite way"): it rises in the east, stands high to the south at noon and sets in the west, so shadows are
        // long in the morning and evening and short at midday; at night it is the old fixed ceiling slant, dimmed
        const sh = sunHour.v, sd = sunHour.day;
        const az = ((sh - 6) / 12) * Math.PI; // 0 east at 6 AM, PI west at 6 PM
        const elev = 4 + 14 * Math.sin(Math.max(0, Math.min(Math.PI, az)));
        // the sun comes in through the windows (user, Dec 19: "the sun comes from the windows"; "all the outside walls
        // have windows and should let light in"): it slants in from the nearest outer wall, leaning with the hour, and
        // is strongest by the glass, fading toward the core of the floor
        const dW = pp.x, dE = W - pp.x, dN = pp.z, dS = H - pp.z;
        const nearest = Math.min(dW, dE, dN, dS);
        const ox = nearest === dW ? -1 : nearest === dE ? 1 : 0, oz = nearest === dN ? -1 : nearest === dS ? 1 : 0;
        sunHour.reach = 1 - 0.65 * Math.min(1, Math.max(0, (nearest - 6) / 50));
        const lean = Math.cos(az) * 5; // morning light leans in from the east, evening from the west
        const sx = ox * 12 + (oz !== 0 ? lean : 0), sz = oz * 12 + (ox !== 0 ? lean * 0.5 : 0);
        // long lamp shadows at night (user, Dec 21, the pixel-art clip): once the sun is down the key light comes from the
        // lamp nearest you, low, so people and furniture throw long shadows away from it; it eases between lamps
        let nx = -5, nz = -7, ny = 11;
        {
          let best: { x: number; z: number } | null = null, bd = 144;
          for (const s2 of lightSources) { if (s2.d < 8) continue; const d = (s2.x - pp.x) ** 2 + (s2.z - pp.z) ** 2; if (d < bd) { bd = d; best = s2; } }
          if (best) { lampDir.x += ((best.x - pp.x) - lampDir.x) * 0.04; lampDir.z += ((best.z - pp.z) - lampDir.z) * 0.04; lampDir.on += (1 - lampDir.on) * 0.04; }
          else lampDir.on += (0 - lampDir.on) * 0.04;
          const len = Math.hypot(lampDir.x, lampDir.z) || 1;
          const k = lampDir.on;
          nx = -5 * (1 - k) + (lampDir.x / len) * 9 * k; nz = -7 * (1 - k) + (lampDir.z / len) * 9 * k; ny = 11 * (1 - k) + 3.2 * k;
        }
        keyLight.position.set(pp.x + (sx * sd + nx * (1 - sd)), elev * sd + ny * (1 - sd), pp.z + (sz * sd + nz * (1 - sd)));
        // in a fight the key light drops low behind the other one, so both throw long soft shadows toward you
        if (fightLit > 0.01) { const f = fightLit, k = keyLight.position; k.set(k.x + (pp.x + fightDir.x - k.x) * f, k.y + (3.4 - k.y) * f, k.z + (pp.z + fightDir.z - k.z) * f); }
        keyLight.shadow.radius = 9 + 5 * fightLit;
        keyLight.target.position.set(pp.x, 0, pp.z);
        // window pools follow the sun: bright by day, gone at night; the morning sun leans them west, the evening east
        for (const w of winPools) {
          (w.mesh.material as THREE.MeshBasicMaterial).opacity = sd * 0.45;
          w.mesh.visible = sd > 0.02;
          const shift = -Math.cos(az) * 0.6;
          if (w.side === "n" || w.side === "s") w.mesh.position.x = shift; else w.mesh.position.z = shift * 0.5;
        }
        fillLight.position.set(pp.x + 7, 14, pp.z + 4);
        fillLight.target.position.set(pp.x, 0, pp.z);
      }
      if (towerLights.cool.length) {
        const cx = Math.round(pp.x / 14) * 14;
        towerLights.cool.forEach((l, i) => l.position.set(Math.min(W - 4, Math.max(8, cx + (i - 3) * 14)), 3, H / 2));
        const wx = Math.round(pp.x / 30) * 30, wz = Math.round(pp.z / 30) * 30;
        towerLights.warm.forEach((l, i) => l.position.set(Math.min(W - 4, Math.max(4, wx + ((i % 3) - 1) * 30)), 2.8, Math.min(H - 4, Math.max(4, wz + (Math.floor(i / 3) - 1) * 30))));
      }
      // ease toward the requested quarter turn (Q/E, LB/RB, touch turn buttons)
      const targetYaw = (p.viewQuarter ?? 0) * (Math.PI / 2);
      yaw += (targetYaw - yaw) * (1 - Math.exp(-dt * 6)); // a softer glide for small turns, the same at any frame rate
      // portrait phones get a farther camera so the room around the player stays readable
      const portrait = Math.max(1, host.clientHeight / Math.max(1, host.clientWidth));
      // zoom glides too (a pinch or the wheel used to jump the camera in one frame)
      zoomS += (Math.max(0.3, p.zoom) - zoomS) * (1 - Math.exp(-dt * 8));
      arrive += (1 - arrive) * (1 - Math.exp(-dt * 0.9));
      // the letters belong to the world (user, Dec 18, the @ansenjeo clip): zoom in and they grow into readable type,
      // zoom out and they shrink into fine texture; held between 0.8x and 2.2x of the base cell
      { const want = Math.min(2.2, Math.max(0.65, zoomS)); if (Math.abs(want - cellZoom) > 0.01) { cellZoom = want; } }
      { const cv = CELL * renderer.getPixelRatio() * cellZoom * (getLook().clean ? HIFI_CELL : 1); if (Math.abs(shader.uniforms.cell.value - cv) > 0.01) shader.uniforms.cell.value = cv; }
      // [FULL] cinematic, same point of view (user, Dec 22: "we don't want it fight style side to side, the camera shouldn't
      // change that drastically"), then "more subtle, like a space movie, slow and steady": your own overhead view floats a few
      // degrees and creeps closer (cameraDrift), and comes back to where it was when the scene ends
      const cin = propsRef.current.cinema;
      { // a heavy camera: it gathers speed and settles, never starts or stops at once
        const h = Math.min(dt, 0.05), w0 = 0.6;
        cineV += (((cin ? cin.strength : 0) - cineS) * w0 * w0 - 2 * w0 * cineV) * h;
        cineS = Math.max(0, cineS + cineV * h);
        if (cin || cineS > 0.01) cineT += h; else if (cineT > 0) { cineT = 0; cineShot++; }
      }
      const glide = cameraDrift(stillView ? 0 : cineT, cineShot);
      if (cin) { cineAt.x += (cin.x + 0.5 - cineAt.x) * Math.min(1, dt * 1.4); cineAt.z += (cin.y + 0.5 - cineAt.z) * Math.min(1, dt * 1.4); if (!cineAt.ready) { cineAt.x = cin.x + 0.5; cineAt.z = cin.y + 0.5; cineAt.ready = true; } }
      else if (cineS < 0.01) cineAt.ready = false;
      // strength 1 is a foe on his feet (a knockdown pushes past it, a conversation stays under it)
      lockT = cin && cin.strength === 1 ? Math.min(1, lockT + dt * 4) : 0;
      const dist = (10.5 * Math.pow(portrait, 0.85)) / (zoomS * arrive) / (1 + (0.2 + glide.push) * cineS); // a gentle push-in that keeps creeping
      const cs1 = Math.min(1, cineS), gs = Math.min(1, cineS * 1.6); // past 1 is a knockdown: a touch closer
      // a true three-quarter view (user, Dec 22: "too top down, needs more angle"): about 45 degrees down, so you see faces,
      // clothes and shop fronts instead of hair and rooftops
      const slant = dist * 1.118, pitch = VIEW_PITCH - glide.tilt * gs;
      const high = slant * Math.sin(pitch), back = slant * Math.cos(pitch);
      const cy = yaw + glide.yaw * gs;
      {
        const w = propsRef.current.watch;
        // the camera leads where you are going (user, Dec 19, the clip: "that camera scroll with the detail"): it eases a
        // little ahead along your direction of travel, so the floor scrolls into view instead of trailing behind you
        if (dt > 0 && camLead.ready) {
          const vx = (pp.x - camLead.px) / dt, vz = (pp.z - camLead.pz) / dt;
          const sp = Math.hypot(vx, vz), cap = 2.4 / Math.max(0.6, zoomS);
          const want = sp > 0.4 && sp < 40 ? Math.min(cap, sp * 0.55) / sp : 0;
          const kl = 1 - Math.exp(-dt * (want ? 1.4 : 0.9));
          camLead.x += (vx * want - camLead.x) * kl; camLead.z += (vz * want - camLead.z) * kl;
        }
        camLead.px = pp.x; camLead.pz = pp.z; camLead.ready = true;
        let tx = w ? w.x + 0.5 : pp.x + camLead.x, tz = w ? w.y + 0.5 : pp.z + camLead.z;
        if (cineS > 0.001 && cineAt.ready) { tx += ((pp.x + cineAt.x) / 2 - tx) * cs1; tz += ((pp.z + cineAt.z) / 2 - tz) * cs1; }
        if (!camReady) { camC.set(tx, 0, tz); camReady = true; }
        // critically damped follow (exponential, frame-rate independent): no shudder when a frame runs long
        const k = 1 - Math.exp(-dt * (w ? 1.6 : 5 - 2.6 * cs1));
        camC.x += (tx - camC.x) * k; camC.z += (tz - camC.z) * k;
      }
      camera.position.set(camC.x - Math.sin(cy) * back, 0.85 + high, camC.z + Math.cos(cy) * back);
      camera.lookAt(camC.x, 0.85, camC.z);
      if (gs > 0.001) { camera.rotateZ(glide.roll * gs); camera.updateMatrixWorld(); }
      {
        const la = propsRef.current.labelAt;
        if (la) {
          tagV.set(la.x + 0.5, 2.9, la.y + 0.5).project(camera);
          tag.textContent = la.text;
          tag.style.display = "block";
          tag.style.transform = `translate(${((tagV.x + 1) / 2) * host.clientWidth}px, ${((1 - tagV.y) / 2) * host.clientHeight}px) translate(-50%,-100%)`;
        } else tag.style.display = "none";
        // store sign overlays: on screen, not too far, scaled a little with zoom
        const narrow = host.clientWidth < 640;
        const sc = Math.max(0.75, Math.min(1.25, p.zoom * 1.1)) * (narrow ? 0.62 : 1);
        const tagEdge = narrow ? 0.82 : 1.1;
        for (const [id, m] of propMeshes) {
          const sk = String(m.userData.spriteKey ?? "");
          if (!sk.startsWith("namesign-")) continue;
          const el = signTag(id, sk);
          tagV.set(m.position.x, 3.9, m.position.z).project(camera);
          const on = tagV.z < 1 && Math.abs(tagV.x) < tagEdge && Math.abs(tagV.y) < tagEdge && Math.hypot(m.position.x - camC.x, m.position.z - camC.z) < 70;
          el.style.display = on ? "flex" : "none";
          if (on) el.style.transform = `translate(${((tagV.x + 1) / 2) * host.clientWidth}px, ${((1 - tagV.y) / 2) * host.clientHeight}px) translate(-50%,-50%) scale(${sc})`;
        }
        for (const [id, el] of signTags) if (!propMeshes.has(id)) { el.remove(); signTags.delete(id); }
        {
          // your own suite, and suites other players hold: a sign with the holder's logo and name over the door
          const drawSign = (el: HTMLDivElement, os: { x: number; y: number; name: string; logo: { shape: string; fg: string; bg: string; glyph: string }; image?: string }) => {
            tagV.set(os.x + 0.5, 3.9, os.y + 0.5).project(camera);
            const on = tagV.z < 1 && Math.abs(tagV.x) < 1.1 && Math.abs(tagV.y) < 1.1 && Math.hypot(os.x - camC.x, os.y - camC.z) < 70;
            const key = `${os.name}|${os.image ? os.image.length : ""}|${os.logo.shape}${os.logo.fg}${os.logo.bg}${os.logo.glyph}`;
            if (el.dataset.key !== key) {
              el.dataset.key = key;
              el.replaceChildren();
              const lg = os.logo;
              el.style.borderColor = lg.fg; el.style.color = lg.fg; el.style.boxShadow = `0 0 10px ${lg.fg}55`;
              if (os.image) {
                const im = document.createElement("img"); im.src = os.image; im.alt = ""; im.style.cssText = "width:44px;height:44px;object-fit:cover;border-radius:3px";
                el.appendChild(im);
              }
              const nm = document.createElement("span"); nm.textContent = os.name; el.appendChild(nm);
            }
            el.style.display = on ? "flex" : "none";
            if (on) el.style.transform = `translate(${((tagV.x + 1) / 2) * host.clientWidth}px, ${((1 - tagV.y) / 2) * host.clientHeight}px) translate(-50%,-50%) scale(${sc})`;
          };
          const os = propsRef.current.ownSign;
          if (os) drawSign(ownSignEl, os); else ownSignEl.style.display = "none";
          const seenSigns = new Set<string>();
          for (const o of propsRef.current.otherSigns ?? []) {
            seenSigns.add(o.key);
            let el = otherSignEls.get(o.key);
            if (!el) { el = ownSignEl.cloneNode(false) as HTMLDivElement; el.dataset.key = ""; host.appendChild(el); otherSignEls.set(o.key, el); }
            drawSign(el, o);
          }
          for (const [k, el] of otherSignEls) if (!seenSigns.has(k)) { el.remove(); otherSignEls.delete(k); }
        }
        {
          const wp = propsRef.current.waypoint;
          if (wp) {
            tagV.set(wp.x + 0.5, 3.4, wp.y + 0.5).project(camera);
            const W2 = host.clientWidth, H2 = host.clientHeight;
            let sx = ((tagV.x + 1) / 2) * W2, sy = ((1 - tagV.y) / 2) * H2;
            const off = tagV.z > 1 || sx < 40 || sx > W2 - 40 || sy < 60 || sy > H2 - 40;
            if (tagV.z > 1) { sx = W2 - sx; sy = H2 - sy; }
            sx = Math.max(70, Math.min(W2 - 70, sx)); sy = Math.max(70, Math.min(H2 - 60, sy));
            const m = Math.round(Math.hypot(wp.x + 0.5 - pp.x, wp.y + 0.5 - pp.z) / 2);
            beaconText.textContent = `${wp.label} · ${m} M`;
            beaconArrow.textContent = off ? "◆" : "▼";
            beacon.style.display = "flex";
            beacon.style.transform = `translate(${sx}px, ${sy}px) translate(-50%,-100%) translateY(${Math.sin(now / 300) * 4}px)`;
          } else beacon.style.display = "none";
          if (lockT > 0 && cin) {
            lockV.set(cineAt.x + (pp.x - cineAt.x) * 0.1, 1.3, cineAt.z + (pp.z - cineAt.z) * 0.1).project(camera);
            const k = 1 + (1 - lockT) * 1.6;
            lock.style.display = lockV.z > 1 ? "none" : "block";
            lock.style.opacity = String(0.35 + lockT * 0.65);
            lock.style.transform = `translate(${((lockV.x + 1) / 2) * host.clientWidth}px, ${((1 - lockV.y) / 2) * host.clientHeight}px) rotate(${(1 - lockT) * 45}deg) scale(${k})`;
          } else lock.style.display = "none";
        }
      }
      renderer.setRenderTarget(target);
      {
        const care = propsRef.current.care ?? 1;
        const dim = 0.55 + 0.45 * Math.max(0, Math.min(1, care));
        // low fill: the lighting objects light the space, with shadow and darkness between them (user, Dec 17)
        // shadows read as soft, warm shade with the ground still visible in them, never black pits
        // (user, Dec 17: "I think our issue is shadows")
        // daylight (user, Dec 18: "the amber lighting doesn't give me natural light; glass windows round the whole bottom
        // of the lobby, plenty of natural light"): by day the lobby is lit by the sky through its glass front, upper
        // floors a little less; suites have their own neutral office light; evening and night fall back to lamps
        const nowD = new Date(); const hr = nowD.getHours() + nowD.getMinutes() / 60;
        const ss = (a: number, b: number, v: number) => { const x = Math.max(0, Math.min(1, (v - a) / (b - a))); return x * x * (3 - 2 * x); };
        const dayAmt = ss(6, 8, hr) * (1 - ss(17.5, 19.5, hr));
        const lobbyLit = propsRef.current.floorRows?.[H - 1]?.[Math.floor(W / 2)] === ".";
        const plr = propsRef.current.player;
        const rid = plr && W === PLATE.width && H === PLATE.height ? roomAt(plr.x, plr.y, lobbyLit ? PLATE.lobbyEdges : PLATE.upperEdges).id : "walkway";
        // the vault has no windows and no office tubes: lamps only, day and night, in a cool dark
        const vault = !!vaultAt && !!plr && plr.x >= vaultAt.x0 && plr.x <= vaultAt.x1 && plr.y >= vaultAt.y0 && plr.y <= vaultAt.y1;
        const inSuite = !vault && !(rid === "walkway" || rid === "corridor" || rid.endsWith("-service") || rid.startsWith("back"));
        const sun = (vault ? 0 : dayAmt) * (lobbyLit ? 1 : 0.8) * sunHour.reach;
        const cool = Math.max(sun, inSuite ? 0.75 : 0);
        ambient.color.copy(AMB_WARM).lerp(inSuite ? AMB_OFFICE : AMB_DAY, cool);
        hemi.color.copy(SKY_WARM).lerp(SKY_DAY, cool);
        keyLight.color.copy(KEY_WARM).lerp(KEY_DAY, cool);
        sunHour.v = hr; sunHour.day = dayAmt;
        // contrast is the point (user, Dec 19: "the contrast is key"): by day a strong sun and a softer fill, so light
        // and shade are both clear; by night the opposite: the fill drops away and the lamps carry the room, dark between
        // them. Suites keep their office lights on at any hour.
        const night = vault ? 1 : inSuite ? 0 : 1 - dayAmt;
        keyLight.intensity = 0.7 + 3.1 * sun + (inSuite ? 0.4 : 0) + 0.6 * night * lampDir.on;
        shader.uniforms.warmth.value = 1 - 0.85 * cool;
        ambient.intensity = 1.3 * lift * dim * (1 - 0.36 * night) * (1 - 0.12 * sun + (inSuite ? 0.15 : 0));
        hemi.intensity = 0.95 * lift * dim * (1 - 0.48 * night) * (1 + 0.15 * sun);
        if (vault) { ambient.color.lerp(AMB_VAULT, 0.8); hemi.color.lerp(AMB_VAULT, 0.7); ambient.intensity *= 0.9; hemi.intensity *= 0.8; }
        lampBoost.v = vault ? 0.62 : 1 + 0.7 * night;
        BEAM_MAT.opacity = 0.11 * night; BEAM_MAT.visible = night > 0.05;
        const neon = Math.max(0, Math.min(1, (0.9 - care) / 0.6));
        const flick = 0.75 + 0.25 * Math.sin(now / 130) * Math.sin(now / 410);
        neonA.intensity = 90 * neon * flick;
        neonB.intensity = 90 * neon * (1.15 - flick * 0.3);
        if (fightLit > 0.01) {
          const f = fightLit, burn = 0.92 + 0.08 * Math.sin(now / 90) * Math.sin(now / 230);
          neonA.intensity += (9 * burn - neonA.intensity) * f; neonB.intensity += (6 * burn - neonB.intensity) * f;
          ambient.intensity *= 1 - 0.35 * f; hemi.intensity *= 1 - 0.35 * f; lampBoost.v *= 1 - 0.35 * f;
          keyLight.color.lerp(FIGHT_KEY, f * 0.4); keyLight.intensity += (2.4 - keyLight.intensity) * f;
          shader.uniforms.warmth.value += (1 - shader.uniforms.warmth.value) * f;
        }
      }
      { // nothing hung from the ceiling or standing tall ever hides the player: what the camera sees them through steps aside
        const P = propsRef.current.player, bx = camera.position.x - camC.x, bz = camera.position.z - camC.z, bl = Math.hypot(bx, bz) || 1, slope = bl / Math.max(1, camera.position.y);
        if (P) for (const m of overhead) {
          const h = (m.userData.over ?? m.userData.tall) as number, tall = m.userData.tall !== undefined;
          const dx = m.position.x - (P.x + 0.5), dz = m.position.z - (P.y + 0.5), along = (dx * bx + dz * bz) / bl, side = Math.abs(dx * bz - dz * bx) / bl;
          const hides = tall ? side < 1.1 && along > 0.3 && along < h * slope + 0.5 : side < 2.2 && Math.abs(along - (h - 0.9) * slope) < 1.9;
          if (tall) m.scale.y += ((hides ? 0.16 : 1) - m.scale.y) * Math.min(1, dt * 6); else m.visible = !hides && !m.userData.asleep;
        }
        for (const m of waters) { const w = m.userData.water as { pool: THREE.Object3D; bowl: THREE.Object3D; drops: THREE.Group; jet: THREE.Object3D }; w.pool.rotation.z = now / 9000; w.bowl.rotation.z = -now / 5000; w.drops.children.forEach((d, i) => { d.scale.y = 0.8 + 0.25 * Math.sin(now / 130 + i * 1.7); }); w.jet.scale.y = 0.85 + 0.2 * Math.sin(now / 210); }
      }
      for (const m of propMeshes.values()) {
        const sl = m.userData.slide as { axis: "x" | "z"; panel: THREE.Object3D; /** how far it goes, and the radius it rolls on */ dist?: number; roll?: number } | undefined;
        if (!sl) continue;
        const want = m.userData.wantOpen ? sl.dist ?? 0.92 : 0;
        const cur = sl.panel.position[sl.axis];
        if (Math.abs(want - cur) > 0.001) { sl.panel.position[sl.axis] = cur + (want - cur) * Math.min(1, dt * (sl.roll ? 2.6 : 5)); if (sl.roll) sl.panel.rotation.z = -sl.panel.position[sl.axis] / sl.roll; }
      }
      // each room is its own scene: everything outside the player's room is cut away, but the cut drifts to the new room
      // like fog lifting instead of snapping
      const pl = propsRef.current.player;
      if (pl && propsRef.current.floorRows && W === PLATE.width && H === PLATE.height) {
        const lobbyPlan = propsRef.current.floorRows[H - 1]?.[Math.floor(W / 2)] === ".";
        const wt = propsRef.current.watch;
        const want = propsRef.current.focusRect ?? roomAt(wt ? wt.x : pl.x, wt ? wt.y : pl.y, lobbyPlan ? PLATE.lobbyEdges : PLATE.upperEdges);
        if (!viewRect) viewRect = { ...want };
        const k = Math.min(1, dt * 2.2);
        viewRect.x0 += (want.x0 - viewRect.x0) * k; viewRect.x1 += (want.x1 - viewRect.x1) * k;
        viewRect.y0 += (want.y0 - viewRect.y0) * k; viewRect.y1 += (want.y1 - viewRect.y1) * k;
        const rm = viewRect;
        const m = 1.2;
        const [a, b, c, d] = roomPlanes;
        a.set(new THREE.Vector3(1, 0, 0), -(rm.x0 - m)); b.set(new THREE.Vector3(-1, 0, 0), rm.x1 + m);
        c.set(new THREE.Vector3(0, 0, 1), -(rm.y0 - m)); d.set(new THREE.Vector3(0, 0, -1), rm.y1 + m);
        // lids over the rooms you are not in (the clipping planes stay off: the lids do the hiding)
        for (const rf of roofs) {
          const inside = pl.x >= rf.r.x0 && pl.x <= rf.r.x1 && pl.y >= rf.r.y0 && pl.y <= rf.r.y1;
          // through glass and nearby: a light haze; far rooms: thicker; your own room: clear. Changes slowly, like eyes adjusting.
          const cx = Math.max(rf.r.x0, Math.min(rf.r.x1, pl.x)), cy = Math.max(rf.r.y0, Math.min(rf.r.y1, pl.y));
          const dist = Math.hypot(cx - pl.x, cy - pl.y);
          const want = inside ? 0 : Math.min(0.5, 0.16 + dist / 110);
          rf.mat.opacity += (want - rf.mat.opacity) * Math.min(1, dt * 0.6);
          rf.mesh.visible = rf.mat.opacity > 0.02;
        }
        // private rooms (user, Dec 18: "fog out the room so we can't see inside"): a frosted lid over each private room,
        // lifted only for whoever is inside it
        const pr = propsRef.current.privacyRects ?? [];
        const pk = pr.map((r) => `${r.x0},${r.y0},${r.x1},${r.y1}`).join("|");
        if (pk !== privKey) {
          privKey = pk;
          for (const l of privLids) { scene.remove(l.mesh); l.mesh.geometry.dispose(); l.mat.dispose(); }
          privLids = pr.map((r) => {
            const mat = new THREE.MeshBasicMaterial({ color: 0xc3ccd3, transparent: true, opacity: 1, depthWrite: true });
            // privacy fog on the glass (user, Dec 21: "protected from all sides of a cube"; "most of them have glass
            // walls, I mean the privacy fog"): the room's glass turns to milky frosted glass on every side and over the
            // top, so no camera turn or zoom sees in. Only a look: doors and walls work exactly as before
            const h = WALL_H + 0.15;
            const mesh = new THREE.Mesh(new THREE.BoxGeometry(r.x1 - r.x0 + 1.6, h, r.y1 - r.y0 + 1.6), mat);
            mesh.position.set((r.x0 + r.x1 + 1) / 2, h / 2 - 0.02, (r.y0 + r.y1 + 1) / 2);
            mesh.renderOrder = 6;
            scene.add(mesh);
            return { mesh, mat, r };
          });
        }
        for (const l of privLids) {
          const inside = pl.x >= l.r.x0 - 0.5 && pl.x <= l.r.x1 + 0.5 && pl.y >= l.r.y0 - 0.5 && pl.y <= l.r.y1 + 0.5;
          const want = inside ? 0 : 1;
          l.mat.opacity += (want - l.mat.opacity) * Math.min(1, dt * 3);
          l.mesh.visible = l.mat.opacity > 0.02;
        }
        void roomPlanes;
      } else renderer.clippingPlanes = [];
      { const lk = getLook(); shader.uniforms.clean.value = lk.clean ? 1 : 0; renderer.toneMappingExposure = 1.6 * lk.brightness; if (keyLight.castShadow !== lk.shadows) keyLight.castShadow = lk.shadows; }
      // whatever is well out of the picture sleeps: a floor holds about 17,000 parts and the camera sees a few hundred
      aim(camera);
      for (const m of propMeshes.values()) asleep(m);
      for (const r of rigs.values()) asleep(r.group); // they keep walking; only their bodies rest
      renderer.render(scene, camera);
      renderer.clippingPlanes = [];
      renderer.setRenderTarget(null);
      shader.uniforms.time.value = now / 1000;
      cutU.uP.value.set(pp.x, 0, pp.z); cutU.uC.value.copy(camera.position);
      renderer.render(post, postCam);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener("pointerdown", onDown);
      el.removeEventListener("pointerup", onUp);
      el.removeEventListener("pointercancel", onUp);
      target.dispose();
      renderer.dispose();
      host.removeChild(el);
    };
  }, []);

  return <div ref={hostRef} className={props.className} aria-label={props.ariaLabel} role="img" style={{ background: "#000" }} />;
}
