import { useEffect, useRef } from "react";
import type { LobbyCanvasProps } from "./LobbyCanvas";

/**
 * SIMPLE view (user, Dec 21: "the asc demo early on that was just shapes and letters and numbers ... interesting for a mobile version"):
 * the same world drawn straight down as one character per tile, like a terminal roguelike. Walls #, doors +, things by
 * their shape, people by a letter, you as @. Lamps throw warm pools of light into a cool dark room (lighting is the key).
 * Cheap enough for any phone; the full 3D view stays the desktop and Steam look.
 */

type Glyph = { ch: string; color: string; light?: string };

const G = (ch: string, color: string, light?: string): Glyph => ({ ch, color, light });

/** what each thing looks like, by the start of its sprite key */
const PROPS: Array<[RegExp, Glyph]> = [
  [/^office-wall/, G("#", "#5f8494")], [/^slidedoor/, G("¦", "#5fd8e8")],
  [/^(glass-door|door|doorv)/, G("¦", "#5fd8e8")],
  [/^(counter|bar-counter)/, G("=", "#b48a5a")],
  [/^(desk-terminal|terminal|console)/, G("▣", "#7dff9b", "rgba(80,255,140,0.18)")],
  [/^desk/, G("π", "#c99a62")],
  [/^(chair|stool|seating|bench|sofa|couch)/, G("h", "#9a7b58")],
  [/^chess/, G("♞", "#e8d3a4")],
  [/^(goodstable|table|pool)/, G("Ŧ", "#b08a60")],
  [/^bed/, G("≡", "#8fa3c8")],
  [/^(atm|cash)/, G("$", "#ffd166", "rgba(255,210,110,0.16)")],
  [/^(vending|vend)/, G("V", "#ff5fd2", "rgba(255,90,210,0.18)")],
  [/^payphone/, G("☏", "#5fd8e8")],
  [/^elevator/, G("E", "#ffb347")],
  [/^service/, G("S", "#ffb347")],
  [/^stair/, G("≣", "#9fd3ff")],
  [/^(fountain|footprint-water)/, G("≈", "#7fd4e0")],
  [/^column/, G("●", "#b8ae9c")],
  [/^(plant|planter|tree|leaf|gardenbed|footprint-green)/, G("♣", "#5fcf6a")],
  [/^(radio|boombox|stereo)/, G("♪", "#ff7ad9")],
  [/^(tv|crt)/, G("▤", "#6fa8ff", "rgba(90,140,255,0.2)")],
  [/^(pendant|light|lamp|floorlamp|hall-lamp)/, G("*", "#ffd28a", "rgba(255,190,110,0.32)")],
  [/^(fire|barrel|campfire)/, G("▲", "#ff7a3a", "rgba(255,120,50,0.42)")],
  [/^(bin|trash)/, G("u", "#7c8a70")],
  [/^(cooler|water)/, G("o", "#7fd4ff")],
  [/^(toilet|sink|stall)/, G("o", "#c8d2dc")],
  [/^quest-/, G("◈", "#ffc23a", "rgba(255,194,58,0.3)")], [/^vault-gold/, G("▲", "#e2b13c")], [/^vault-cash/, G("$", "#94b088")], [/^vault-table/, G("╦", "#c9a050")], [/^vault-(door|gap)/, G("◎", "#b4bdc6")], [/^vault-boxes/, G("▤", "#8f99a3")],
  [/^(safe|locker|closet|wardrobe)/, G("■", "#8c8c96")],
  [/^(directory|jobboard|classifieds)/, G("i", "#ffd166")],
  [/^exit/, G("x", "#5dff7a", "rgba(80,255,120,0.14)")],
  [/^(item|cash-drop|fiat)/, G("•", "#ffd166")],
  [/^svc-power/, G("‡", "#ffb02e")],
  [/^svc-water/, G("║", "#6fb4ff")],
  [/^svc-panel/, G("¤", "#5dff7a", "rgba(80,255,120,0.14)")],
  [/^(hatch|ladder)/, G("H", "#ffb347", "rgba(255,179,71,0.25)")],
  [/^svc-shelf/, G("≡", "#b08850")],
  [/^svc-mop/, G("!", "#d8a030")],
  [/^(crate)/, G("▫", "#c79a5c")],
  [/^(scooter|parked|cart|ape)/, G("ő", "#7cf2d0")],
  [/^(generator|pump|tank)/, G("Ω", "#7cdd8a")],
  [/^(curtain)/, G(":", "#6c7a8c")],
];
const SKIP = /^(goods-|rug|paving|sign|shopsign|namesign|decor|art|ceiling|floor-model|missing-)/;

/** NPCs are shapes, by what they do, in their role's color (user, Dec 21: "employees and NPCs are shapes") */
const PEOPLE: Array<[RegExp, string, string]> = [
  [/pet-dog/, "d", "#e0b070"],
  [/pet-cat/, "c", "#e0b070"],
  [/^agent-ffb02e/, "◎", "#ffb02e"],
  [/^agent-ff2bd6/, "◎", "#ff2bd6"],
  [/^agent-/, "◎", "#22e6ff"],
  [/security|guard/, "■", "#6fa8ff"],
  [/collector|banker|suit|boss|realtor/, "◆", "#c0c8d8"],
  [/yakuza|family|lieutenant|plug|dealer/, "▼", "#ff4d5a"],
  [/medic|doctor|nurse|clinic/, "✚", "#e8f6ff"],
  [/crew|builder|courier|trash|shipping/, "▲", "#ffcf4a"],
  [/refugee|beggar/, "●", "#a08a6a"],
  [/thief/, "◇", "#8a6aff"],
  [/child|kid/, "•", "#ffd9a8"],
  [/shop|keeper|clerk/, "▪", "#d9a066"],
];
/** sitting: the hollow form of the same shape */
const HOLLOW: Record<string, string> = { "■": "□", "◆": "◇", "▼": "▽", "▲": "△", "●": "○", "▪": "▫", "•": "∘", "✚": "+" };
/** real players by standing (user, Dec 21): the owner a star, staff a shape, guests a special character */
const PLAYER_GLYPH: Record<string, string> = { owner: "★", staff: "◆", guest: "@" };

function propGlyph(key: string): Glyph | null {
  if (SKIP.test(key)) return null;
  for (const [re, g] of PROPS) if (re.test(key)) return g;
  return null;
}

function personGlyph(kind = "", id = ""): [string, string] {
  const s = `${kind} ${id}`.toLowerCase();
  for (const [re, ch, color] of PEOPLE) if (re.test(s)) return [ch, color];
  return ["●", "#e6d3b0"];
}

/** Letter size: by the zoom alone, or with just an office on screen, as big as fits it (the zoom still works on top). */
const PHONE_ZOOM = 0.75;
/** Room kept for the status bar above and the controls below. */
const TOP = 98, BOTTOM = 150;
function cellOf(p: LobbyCanvasProps, w: number, h: number): number {
  if (!p.only) return Math.max(6, Math.round(11 * p.zoom));
  const W = p.only.x1 - p.only.x0 + 3, H = p.only.y1 - p.only.y0 + 3;
  const fit = Math.min(34, Math.max(11, Math.min(w / W, (h - TOP - BOTTOM) / (H * 1.35))));
  return Math.max(6, Math.round(fit * (p.zoom / PHONE_ZOOM)));
}
/** Where the view centers: on you, but it stops at the walls, and an office that fits on the screen stands still in the middle, clear of the controls. */
export function centerOf(p: Pick<LobbyCanvasProps, "only" | "watch" | "floorWidth" | "floorHeight">, w: number, h: number, cw: number, ch: number, focus: { x: number; y: number }): { x: number; y: number } {
  if (p.watch) return focus;
  // out in the building the view stops at the outer walls, so no dead black space is ever on screen
  const o = p.only ?? { x0: 0, y0: 0, x1: p.floorWidth - 1, y1: p.floorHeight - 1 };
  const low = p.only ? BOTTOM : BOTTOM + 45; // the front door stays clear of the USE button
  const keep = (v: number, a: number, b: number, view: number) => { const half = view / 2 - 1; return b - a + 3 <= view ? (a + b) / 2 : Math.max(a + half - 1, Math.min(b - half + 1, v)); };
  return { x: keep(focus.x, o.x0, o.x1, w / cw), y: keep(focus.y, o.y0, o.y1, (h - TOP - low) / ch) + (low - TOP) / 2 / ch };
}

export function SimpleCanvas(props: LobbyCanvasProps & { className?: string; ariaLabel?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const live = useRef(props);
  live.current = props;
  const cam = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    // props don't move each frame: index them by tile once per change of list
    let lastProps: unknown = null;
    let grid = new Map<number, Glyph>();
    let lights: Array<{ x: number; y: number; c: string }> = [];

    const draw = (t: number) => {
      raf = requestAnimationFrame(draw);
      const p = live.current;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) { canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr); }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (p.props !== lastProps) {
        lastProps = p.props;
        grid = new Map(); lights = [];
        for (const o of p.props ?? []) {
          const g = propGlyph(o.spriteKey);
          if (!g) continue;
          const k = Math.round(o.y) * 4096 + Math.round(o.x);
          if (!grid.has(k) || g.ch !== "¦") grid.set(k, g);
          if (g.light) lights.push({ x: o.x, y: o.y, c: g.light });
        }
      }
      const cw = cellOf(p, w, h), ch = Math.round(cw * 1.35), only = p.only;
      const shown = (x: number, y: number) => !only || (x >= only.x0 - 1.4 && x <= only.x1 + 1.4 && y >= only.y0 - 1.4 && y <= only.y1 + 1.4);
      const focus = centerOf(p, w, h, cw, ch, p.watch ?? p.cameraFocus);
      const c0 = cam.current ?? { ...focus };
      c0.x += (focus.x - c0.x) * 0.18; c0.y += (focus.y - c0.y) * 0.18;
      cam.current = c0;
      const ox = w / 2 - (c0.x + 0.5) * cw, oy = h / 2 - (c0.y + 0.5) * ch;
      const tx0 = Math.max(0, Math.floor(-ox / cw)), tx1 = Math.min(p.floorWidth - 1, Math.ceil((w - ox) / cw));
      const ty0 = Math.max(0, Math.floor(-oy / ch)), ty1 = Math.min(p.floorHeight - 1, Math.ceil((h - oy) / ch));
      const care = p.care ?? 1;

      // a cool, dark room
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = "#05060c"; ctx.fillRect(0, 0, w, h);
      // warm pools of light from every lamp, machine and fire, laid under the letters
      ctx.globalCompositeOperation = "lighter";
      const flick = 0.92 + 0.08 * Math.sin(t / 90);
      ctx.save();
      if (only) { ctx.beginPath(); ctx.rect(ox + (only.x0 - 1) * cw, oy + (only.y0 - 1) * ch, (only.x1 - only.x0 + 3) * cw, (only.y1 - only.y0 + 3) * ch); ctx.clip(); }
      for (const L of lights) {
        if (!shown(L.x, L.y)) continue;
        const sx = ox + (L.x + 0.5) * cw, sy = oy + (L.y + 0.5) * ch;
        const r = cw * 7;
        if (sx < -r || sy < -r || sx > w + r || sy > h + r) continue;
        const g = ctx.createRadialGradient(sx, sy, 0, sx, sy, r);
        g.addColorStop(0, L.c); g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.globalAlpha = (L.c.includes("255,120") ? flick : 1) * (0.55 + 0.45 * care);
        ctx.fillStyle = g; ctx.fillRect(sx - r, sy - r, r * 2, r * 2);
      }
      ctx.restore();
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = "source-over";

      ctx.font = `${Math.round(ch * 0.78)}px "IBM Plex Mono", "Cascadia Mono", Menlo, Consolas, monospace`;
      ctx.textAlign = "center"; ctx.textBaseline = "middle";
      const rows = p.floorRows;
      for (let ty = ty0; ty <= ty1; ty++) {
        const row = rows[ty] ?? "";
        const cy = oy + (ty + 0.5) * ch;
        for (let tx = tx0; tx <= tx1; tx++) {
          if (!shown(tx, ty)) continue;
          const cx = ox + (tx + 0.5) * cw;
          const g = grid.get(ty * 4096 + tx);
          if (g) { ctx.fillStyle = g.color; ctx.fillText(g.ch, cx, cy); continue; }
          const c = row[tx];
          if (c === "#") { ctx.fillStyle = "#4a4f5e"; ctx.fillText("#", cx, cy); }
          else if (c === "+") { ctx.fillStyle = "#5fd8e8"; ctx.fillText("+", cx, cy); }
          else if (c === "%") continue;
          else if (((tx * 7 + ty * 13) & 3) === 0) { ctx.fillStyle = "#1c2130"; ctx.fillText("·", cx, cy); }
        }
      }

      // people
      const put = (x: number, y: number, chr: string, color: string, glow = 0) => {
        const sx = ox + (x + 0.5) * cw, sy = oy + (y + 0.5) * ch;
        if (sx < -cw || sy < -ch || sx > w + cw || sy > h + ch) return null;
        ctx.fillStyle = "#05060c"; ctx.fillRect(sx - cw / 2, sy - ch / 2, cw, ch);
        if (glow) { ctx.shadowColor = color; ctx.shadowBlur = glow; }
        ctx.fillStyle = color; ctx.fillText(chr, sx, sy);
        ctx.shadowBlur = 0;
        return [sx, sy] as const;
      };
      for (const n of p.npcs ?? []) {
        if (!shown(n.x, n.y)) continue;
        if (n.tag) {
          const at = put(n.x, n.y, PLAYER_GLYPH[n.role ?? "guest"] ?? "@", n.role === "owner" ? "#ffd24a" : "#5fe8ff", cw);
          if (at) { ctx.font = `${Math.max(9, Math.round(ch * 0.5))}px monospace`; ctx.fillStyle = "#5fe8ff"; ctx.fillText(n.tag, at[0], at[1] - ch); ctx.font = `${Math.round(ch * 0.78)}px "IBM Plex Mono", Menlo, monospace`; }
          continue;
        }
        const [chr, color] = personGlyph(n.kind, n.id);
        put(n.x, n.y, n.pose === "sit" ? HOLLOW[chr] ?? chr : chr, color);
      }
      const me = p.player;
      put(me.x, me.y, me.ride ? "Ö" : PLAYER_GLYPH[p.myRole ?? "guest"], p.myRole === "owner" ? "#ffd24a" : "#fff3d6", cw * 1.2);

      // the thing you stand by, and the marked destination
      ctx.font = `${Math.max(10, Math.round(ch * 0.55))}px monospace`;
      if (p.labelAt) {
        const sx = ox + (p.labelAt.x + 0.5) * cw, sy = oy + (p.labelAt.y - 0.6) * ch;
        ctx.fillStyle = "#ffd166"; ctx.fillText(`▾ ${p.labelAt.text}`, sx, sy);
      }
      // the office radio is named on the map (user, Dec 23: "obvious on the map so the user can find it"): a ringed ♪, waves while it plays
      if (p.radioTag) {
        const sx = ox + (p.radioTag.x + 0.5) * cw, sy = oy + (p.radioTag.y + 0.5) * ch, R = Math.max(13, cw * 0.8), on = p.radioTag.on;
        ctx.fillStyle = on ? "#ff7ad9" : "#05060c"; ctx.strokeStyle = "#ff7ad9"; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.arc(sx, sy, R, 0, 7); ctx.fill(); ctx.stroke();
        if (on) for (const k of [0, 0.5]) { const f = (t / 1600 + k) % 1; ctx.globalAlpha = (1 - f) * 0.7; ctx.beginPath(); ctx.arc(sx, sy, R + f * R * 1.3, 0, 7); ctx.stroke(); ctx.globalAlpha = 1; }
        ctx.font = `bold ${Math.round(R * 1.25)}px monospace`; ctx.fillStyle = on ? "#05060c" : "#ff7ad9"; ctx.fillText("♪", sx, sy + 1);
        ctx.font = "bold 11px monospace";
        const label = on ? "RADIO · ON" : "RADIO", tw = ctx.measureText(label).width / 2 + 4;
        const lx = Math.max(tw + 4, Math.min(w - tw - 4, sx)), ly = sy - R - 9;
        ctx.fillStyle = "#05060c"; ctx.fillRect(lx - tw, ly - 7, tw * 2, 14); ctx.fillStyle = "#ff7ad9"; ctx.fillText(label, lx, ly);
      }
      if (p.waypoint) {
        let sx = ox + (p.waypoint.x + 0.5) * cw, sy = oy + (p.waypoint.y + 0.5) * ch;
        sx = Math.max(20, Math.min(w - 20, sx)); sy = Math.max(20, Math.min(h - 20, sy));
        ctx.fillStyle = "#ff4fd8"; ctx.fillText(`◆ ${p.waypoint.label}`, sx, sy);
      }
      // soft vignette pulls the eye to the middle
      const v = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
      v.addColorStop(0, "rgba(0,0,0,0)"); v.addColorStop(1, "rgba(2,3,10,0.7)");
      ctx.fillStyle = v; ctx.fillRect(0, 0, w, h);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  // tap to walk, pinch and wheel to zoom
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const pts = new Map<number, { x: number; y: number; t: number; sx: number; sy: number }>();
    let pinch0 = 0, zoom0 = 1;
    const tile = (cx: number, cy: number) => {
      const p = live.current, r = canvas.getBoundingClientRect();
      const cw = cellOf(p, r.width, r.height), ch = Math.round(cw * 1.35);
      const c0 = cam.current ?? p.cameraFocus;
      return { x: Math.floor((cx - r.left - r.width / 2) / cw + c0.x + 0.5), y: Math.floor((cy - r.top - r.height / 2) / ch + c0.y + 0.5) };
    };
    const down = (e: PointerEvent) => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, t: performance.now() });
      if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch0 = Math.hypot(a.x - b.x, a.y - b.y); zoom0 = live.current.zoom; }
    };
    const move = (e: PointerEvent) => {
      const q = pts.get(e.pointerId); if (!q) return;
      q.x = e.clientX; q.y = e.clientY;
      if (pts.size === 2 && pinch0 > 0) {
        const [a, b] = [...pts.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (Math.abs(d / pinch0 - 1) > 0.12) live.current.onZoomChange(Math.max(0.5, Math.min(2.6, zoom0 * d / pinch0)));
      }
    };
    const up = (e: PointerEvent) => {
      const q = pts.get(e.pointerId); pts.delete(e.pointerId);
      if (!q || pts.size) return;
      if (performance.now() - q.t < 300 && Math.hypot(q.x - q.sx, q.y - q.sy) < 10) live.current.onTapToWalk(tile(e.clientX, e.clientY));
      pinch0 = 0;
    };
    const wheel = (e: WheelEvent) => { e.preventDefault(); live.current.onZoomChange(Math.max(0.5, Math.min(2.6, live.current.zoom * (e.deltaY > 0 ? 0.9 : 1.1)))); };
    canvas.addEventListener("pointerdown", down); canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up);
    canvas.addEventListener("wheel", wheel, { passive: false });
    return () => { canvas.removeEventListener("pointerdown", down); canvas.removeEventListener("pointermove", move); canvas.removeEventListener("pointerup", up); canvas.removeEventListener("pointercancel", up); canvas.removeEventListener("wheel", wheel); };
  }, []);

  return <canvas ref={canvasRef} className={props.className} aria-label={props.ariaLabel} data-testid="simple-canvas" style={{ width: "100%", height: "100%", touchAction: "none", display: "block" }} />;
}

export default SimpleCanvas;
