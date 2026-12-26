import { useEffect, useRef, useState } from "react";
import { aimAt, groupFor, groupOf, houseShot, leftFor, moving, newShot, POCKETS, rackUp, R, settle, step, strike, TH, TW, type PoolState } from "../data/pool";
import { sfx } from "../audio/sfx";

/**
 * The pool table, playable: eight-ball against THE HOUSE. Pull back from anywhere on the table like a slingshot and let go;
 * a short pull is a soft shot, and putting your finger back where it started cancels. The table stands upright on a phone.
 */
const INK = "#ffcf7a", FELT = "#1f5f43", FELT2 = "#1b553c", WOOD = "#5a2f1c", BRASS = "#c8973f";
const COLORS = ["#f6efdc", "#e8b23a", "#3a62c8", "#cf3f33", "#6d4bb0", "#e0762e", "#2f8f5a", "#8a2a35", "#1c1820"];
const RAIL = 11, PX = 3, FULL_PULL = 62;

export function PoolGame({ onClose, onDone }: { onClose: () => void; onDone: (won: boolean) => void }) {
  const cv = useRef<HTMLCanvasElement | null>(null);
  const game = useRef<PoolState>(rackUp());
  const [view, setView] = useState<PoolState>(game.current);
  const [tall, setTall] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);
  const aim = useRef<{ x0: number; y0: number; angle: number; power: number } | null>(null);
  const cbs = useRef({ onClose, onDone }); cbs.current = { onClose, onDone };
  useEffect(() => {
    const fit = () => { const p = box.current?.parentElement; if (p) setTall(p.clientHeight > p.clientWidth); };
    fit(); window.addEventListener("resize", fit); return () => window.removeEventListener("resize", fit);
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { e.stopPropagation(); if (e.key === "Escape") { e.preventDefault(); cbs.current.onClose(); } };
    window.addEventListener("keydown", k, true); return () => window.removeEventListener("keydown", k, true);
  }, []);
  useEffect(() => {
    const c = cv.current, g = c?.getContext("2d"); if (!c || !g) return;
    let raf = 0, last = performance.now(), shot = newShot(), rolling = false, think = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const s = game.current, dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (moving(s.balls)) {
        if (!rolling) { rolling = true; shot = newShot(); }
        const n = Math.ceil(dt * 240); let click = 0; const sunk = shot.sunk.length;
        for (let i = 0; i < n; i++) click = Math.max(click, step(s.balls, shot, dt / n));
        if (click > 25) sfx.click(); if (shot.sunk.length > sunk) sfx.coin();
      } else if (rolling) {
        rolling = false; game.current = settle(s, shot); setView(game.current); think = now + 900;
        if (game.current.winner !== null) cbs.current.onDone(game.current.winner === 0);
      } else if (s.winner === null && s.turn === 1 && now > think) { const h = houseShot(s); strike(s.balls, h.angle, h.power); sfx.click(); }
      draw(g, game.current, tall, aim.current, !rolling && s.turn === 0 && s.winner === null);
    };
    raf = requestAnimationFrame(loop); return () => cancelAnimationFrame(raf);
  }, [tall]);
  const w = TW + RAIL * 2, h = TH + RAIL * 2;
  const spot = (e: React.PointerEvent) => { const r = cv.current!.getBoundingClientRect(), a = (e.clientX - r.left) / r.width, b = (e.clientY - r.top) / r.height; return tall ? { x: (1 - b) * w - RAIL, y: a * h - RAIL } : { x: a * w - RAIL, y: b * h - RAIL }; };
  const ready = () => { const s = game.current; return s.turn === 0 && s.winner === null && !moving(s.balls); };
  const mine = groupFor(view, 0), theirs = groupFor(view, 1);
  const need = (side: 0 | 1, g: string | null) => (!g ? "OPEN" : leftFor(view, side) === 0 ? "THE EIGHT" : `${g.toUpperCase()} · ${leftFor(view, side)} LEFT`);
  const over = view.winner !== null;
  return (
    <div ref={box} data-ui-panel="" data-ui-modal="" data-testid="pool-game" style={{ position: "absolute", inset: 0, zIndex: 62, background: "radial-gradient(ellipse at 50% 45%, #3a2413 0%, #150d12 62%, #08060c 100%)", color: INK, fontFamily: "ui-monospace, Menlo, monospace", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 10, padding: "calc(env(safe-area-inset-top) + 8px) 8px calc(env(safe-area-inset-bottom) + 8px)", touchAction: "none" }}>
      <div style={{ display: "flex", width: "100%", maxWidth: 760, justifyContent: "space-between", alignItems: "center", gap: 8, fontSize: 12 }}>
        <div style={{ opacity: view.turn === 0 ? 1 : 0.5 }}><b>{view.turn === 0 ? "▸ YOU" : "YOU"}</b><br />{need(0, mine)}</div>
        <div data-testid="pool-note" style={{ textAlign: "center", flex: 1, minHeight: 32, display: "grid", placeItems: "center" }}>{over ? "" : view.note || (view.turn === 0 ? "YOUR SHOT" : "THE HOUSE LINES ONE UP")}</div>
        <div style={{ opacity: view.turn === 1 ? 1 : 0.5, textAlign: "right" }}><b>{view.turn === 1 ? "▸ THE HOUSE" : "THE HOUSE"}</b><br />{need(1, theirs)}</div>
      </div>
      <canvas ref={cv} data-testid="pool-table" width={(tall ? h : w) * PX} height={(tall ? w : h) * PX}
        style={{ imageRendering: "pixelated", touchAction: "none", cursor: "crosshair", ...(tall ? { height: `min(calc(100% - 128px), ${(100 * w / h).toFixed(1)}vw - 30px)` } : { width: `min(100%, 1100px, calc((100dvh - 170px) * ${(w / h).toFixed(3)}))` }), aspectRatio: tall ? `${h} / ${w}` : `${w} / ${h}`, boxShadow: "0 18px 40px rgba(0,0,0,.6)" }}
        onPointerDown={(e) => { if (!ready()) return; e.currentTarget.setPointerCapture(e.pointerId); const p = spot(e); aim.current = { x0: p.x, y0: p.y, angle: 0, power: 0 }; }}
        onPointerMove={(e) => { const a = aim.current; if (!a) return; const p = spot(e), dx = a.x0 - p.x, dy = a.y0 - p.y, d = Math.hypot(dx, dy); a.power = d < 5 ? 0 : Math.min(1, d / FULL_PULL); if (d >= 5) a.angle = Math.atan2(dy, dx); }}
        onPointerCancel={() => { aim.current = null; }}
        onPointerUp={() => { const a = aim.current; aim.current = null; if (a && a.power > 0 && ready()) { strike(game.current.balls, a.angle, a.power * a.power * 0.75 + a.power * 0.25); sfx.click(); } }} />
      <div style={{ fontSize: 11, opacity: 0.75 }}>PULL BACK AND LET GO</div>
      <button type="button" data-testid="pool-close" onClick={onClose} style={{ background: "#000", color: INK, border: `1px solid ${BRASS}`, borderRadius: 8, font: "inherit", fontSize: 13, padding: "0 18px", minHeight: 44 }}>LEAVE THE TABLE</button>
      {over && <div data-testid="pool-over" style={{ position: "absolute", left: "50%", top: "45%", transform: "translate(-50%,-50%)", background: "#0a0608", border: `2px solid ${BRASS}`, borderRadius: 12, padding: 18, textAlign: "center", width: 250 }}>
        <div style={{ fontSize: 20, letterSpacing: "0.1em" }}>{view.winner === 0 ? "YOU WIN" : "THE HOUSE WINS"}</div><div style={{ fontSize: 12, margin: "8px 0 14px" }}>{view.note}</div>
        <button type="button" data-testid="pool-again" onClick={() => { game.current = rackUp(); setView(game.current); }} style={{ background: BRASS, color: "#1a0d06", border: 0, borderRadius: 8, font: "inherit", fontWeight: 700, minHeight: 44, width: "100%" }}>RACK THEM AGAIN</button>
      </div>}
    </div>
  );
}

function draw(g: CanvasRenderingContext2D, s: PoolState, tall: boolean, aim: { angle: number; power: number } | null, canShoot: boolean) {
  const w = TW + RAIL * 2, h = TH + RAIL * 2;
  g.setTransform(1, 0, 0, 1, 0, 0);
  if (tall) g.setTransform(0, -PX, PX, 0, 0, w * PX); else g.setTransform(PX, 0, 0, PX, 0, 0);
  g.fillStyle = WOOD; g.fillRect(0, 0, w, h);
  g.fillStyle = "#7a4427"; g.fillRect(1.5, 1.5, w - 3, 2); g.fillRect(1.5, h - 3.5, w - 3, 2);
  g.fillStyle = BRASS; for (const k of [1, 2, 3, 5, 6, 7]) { const x = RAIL + (TW * k) / 8; g.fillRect(x - 1, 4.5, 2, 2); g.fillRect(x - 1, h - 6.5, 2, 2); } for (const k of [1, 2, 3]) { const y = RAIL + (TH * k) / 4; g.fillRect(4.5, y - 1, 2, 2); g.fillRect(w - 6.5, y - 1, 2, 2); }
  g.translate(RAIL, RAIL);
  g.fillStyle = "#134231"; g.fillRect(-3, -3, TW + 6, TH + 6);
  g.fillStyle = FELT; g.fillRect(0, 0, TW, TH);
  // a dithered pool of lamplight over the cloth, cool shade toward the cushions
  g.fillStyle = FELT2; for (let y = 0; y < TH; y += 2) for (let x = (y / 2) % 2 ? 2 : 0; x < TW; x += 4) if (((x - 100) / 100) ** 2 + ((y - 50) / 50) ** 2 > 0.75) g.fillRect(x, y, 2, 2);
  g.fillStyle = "#2a7354"; for (let y = 0; y < TH; y += 4) for (let x = (y / 4) % 2 ? 4 : 0; x < TW; x += 8) if (((x - 100) / 62) ** 2 + ((y - 50) / 34) ** 2 < 1) g.fillRect(x, y, 2, 2);
  for (const [x, y] of POCKETS) { g.fillStyle = BRASS; disc(g, x, y, 7.2); g.fillStyle = "#07050a"; disc(g, x, y, 6); }
  if (canShoot && aim && aim.power > 0) {
    const c = s.balls[0], to = aimAt(s.balls, aim.angle), ux = Math.cos(aim.angle), uy = Math.sin(aim.angle), len = Math.hypot(to.x - c.x, to.y - c.y);
    g.fillStyle = "#fff2cf"; for (let d = R + 2; d < len; d += 4) g.fillRect(c.x + ux * d - 0.5, c.y + uy * d - 0.5, 1, 1);
    g.strokeStyle = "#fff2cf"; g.lineWidth = 0.7; g.beginPath(); g.arc(to.x, to.y, R, 0, 7); g.stroke();
    if (to.hit) { const nx = (to.hit.x - to.x) / (R * 2), ny = (to.hit.y - to.y) / (R * 2); g.fillStyle = INK; for (let d = R + 1; d < 20; d += 3) g.fillRect(to.hit.x + nx * d - 0.5, to.hit.y + ny * d - 0.5, 1, 1); }
    const pull = 5 + aim.power * 22; g.lineCap = "butt";
    for (const [col, a, b, t] of [["#0008", pull + 1, pull + 90, 2.6], ["#d8a860", pull, pull + 60, 1.6], ["#3a1a12", pull + 60, pull + 92, 2.4], ["#5aa0d8", pull, pull + 2, 1.6]] as const) { const o = col === "#0008" ? 2 : 0; g.strokeStyle = col; g.lineWidth = t; g.beginPath(); g.moveTo(c.x - ux * a + o, c.y - uy * a + o); g.lineTo(c.x - ux * b + o, c.y - uy * b + o); g.stroke(); }
    g.fillStyle = "#07050a"; g.fillRect(40, TH + 5, 120, 2.6); g.fillStyle = aim.power > 0.8 ? "#ff5a3a" : INK; g.fillRect(40, TH + 5, 120 * aim.power, 2.6);
  } else if (canShoot) { const c = s.balls[0]; g.strokeStyle = "#fff2cf99"; g.lineWidth = 0.6; g.beginPath(); g.arc(c.x, c.y, R + 2, 0, 7); g.stroke(); }
  for (const b of s.balls) if (!b.down) { g.fillStyle = "rgba(6,20,18,.55)"; disc(g, b.x + 1.2, b.y + 1.4, R); }
  for (const b of s.balls) {
    if (b.down) continue;
    const col = COLORS[b.n > 8 ? b.n - 8 : b.n], striped = groupOf(b.n) === "stripes";
    g.fillStyle = striped ? "#f6efdc" : col; disc(g, b.x, b.y, R);
    if (striped) { g.save(); g.beginPath(); g.arc(b.x, b.y, R, 0, 7); g.clip(); g.fillStyle = col; if (tall) g.fillRect(b.x - 1.5, b.y - R, 3, R * 2); else g.fillRect(b.x - R, b.y - 1.5, R * 2, 3); g.restore(); }
    if (b.n === 8) { g.fillStyle = "#f6efdc"; disc(g, b.x, b.y, 1.3); }
    g.fillStyle = "rgba(255,255,255,.85)"; if (tall) g.fillRect(b.x + 0.8, b.y - 1.6, 1, 1); else g.fillRect(b.x - 1.6, b.y - 1.6, 1, 1);
  }
}
const disc = (g: CanvasRenderingContext2D, x: number, y: number, r: number) => { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
