import { useEffect, useMemo, useRef, useState } from "react";
import { sfx } from "../audio/sfx";
import { hearingBeats, rulingBeats, statements, type Beat } from "../data/hearing";
import { caseLine, type Bench, type Case, type Statement } from "../data/lawsuit";
import { drawHall, paintHall, type Hall } from "./court-hall";
import { PortraitArt } from "./DialogueScene";

/**
 * SHADOW COURT in session: a virtual hall of dark columns, and the judge, a sphere made of letters that turns
 * its eye to whoever speaks. The ring round it is the scale: how much of the case is yours. Enter, F, Space or a tap moves
 * on; leaving early lets the hearing run without you.
 */
type Phase = "rise" | "talk" | "choose" | "think" | "ruling";
type Orb = { phase: Phase; look: number; talk: number; scale: number; won: boolean | null; since: number };
const GLYPHS = "SHADOWCOURT0123456789+*%#&=ƒ§";
const TONE = { amber: [255, 190, 104], cyan: [122, 226, 255], green: [122, 255, 158], red: [255, 104, 84] } as const;
const still = () => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

const FLOOR_Y = 0.62, JUDGE_Y = (W: number, H: number) => (H > W ? 0.27 : 0.3);
/** The room and the judge, drawn every frame from a small state the scene writes into `orb`. */
function drawCourt(g: CanvasRenderingContext2D, W: number, H: number, t: number, o: Orb, pts: Float32Array, st: { gaze: number; talk: number; scale: number; col: number[]; spin: number; size: number }, dt: number, hall: Hall) {
  const ease = (k: number) => 1 - Math.exp(-dt * k), age = t - o.since, calm = still();
  const want = o.won === true ? TONE.green : o.won === false ? TONE.red : o.phase === "think" ? TONE.cyan : TONE.amber;
  for (let i = 0; i < 3; i++) st.col[i] += (want[i] - st.col[i]) * ease(4);
  st.gaze += (o.look - st.gaze) * ease(3); st.talk += (o.talk - st.talk) * ease(12); st.scale += (o.scale - st.scale) * ease(1.6);
  st.spin += dt * (o.phase === "think" ? (calm ? 0.8 : 2.6) : 0.22);
  const beat = o.phase === "think" ? 0.84 + 0.05 * Math.sin(age * 5.2) : o.phase === "ruling" ? 1 + 0.28 * Math.exp(-age * 3.2) : 1;
  st.size += (beat - st.size) * ease(o.phase === "ruling" && age < 0.2 ? 40 : 6);
  const [r, gr, b] = st.col, rgba = (a: number, k = 1) => `rgba(${Math.min(255, r * k) | 0},${Math.min(255, gr * k) | 0},${Math.min(255, b * k) | 0},${a})`;
  const cx = W / 2, cy = H * JUDGE_Y(W, H), R = Math.min(W * 0.29, H * 0.19) * st.size, floorY = H * FLOOR_Y;
  const rising = o.phase === "rise" ? Math.min(1, age / 2.2) : 1;
  drawHall(g, hall, W, H, rgba(1), rising * (0.86 + 0.1 * st.talk + 0.04 * Math.sin(t * 1.7)) * (o.phase === "think" ? 0.62 + 0.14 * Math.sin(age * 5.2) : 1) + (o.phase === "ruling" ? 0.6 * Math.exp(-age * 2) : 0));
  g.globalCompositeOperation = "lighter";
  // the shaft of light the judge hangs in, and what it does to the air
  const shaft = g.createLinearGradient(0, 0, 0, floorY); shaft.addColorStop(0, rgba(0.16)); shaft.addColorStop(1, rgba(0.02));
  g.fillStyle = shaft; g.beginPath(); g.moveTo(cx - R * 0.5, 0); g.lineTo(cx + R * 0.5, 0); g.lineTo(cx + R * 1.7, floorY); g.lineTo(cx - R * 1.7, floorY); g.fill();
  const glow = g.createRadialGradient(cx, cy, R * 0.2, cx, cy, R * 2.6); glow.addColorStop(0, rgba(0.22 + st.talk * 0.12)); glow.addColorStop(1, rgba(0)); g.fillStyle = glow; g.fillRect(0, 0, W, floorY + 40);
  // dust turning in the shaft
  if (!calm) for (let i = 0; i < 26; i++) { const q = (i * 0.618) % 1, y = ((q + t * (0.012 + 0.01 * ((i * 7) % 3))) % 1) * floorY, half = R * (0.5 + 1.1 * (y / floorY)); g.fillStyle = rgba(0.35 * Math.abs(Math.sin(t * 0.7 + i * 2.1)), 1.3); const s2 = i % 4 ? 2 : 3; g.fillRect(Math.round(cx + Math.sin(t * 0.16 + i * 4.3) * half), Math.round(y), s2, s2); }
  // two thin orbits, tilted, turning against each other
  for (const [k, tilt, sp] of [[1.52, 0.32, 0.5], [1.36, -0.55, -0.7]] as const) { g.save(); g.translate(cx, cy); g.rotate(tilt + Math.sin(t * 0.2) * 0.05); g.strokeStyle = rgba(0.28); g.beginPath(); g.ellipse(0, 0, R * k, R * k * 0.24, 0, 0, 7); g.stroke(); const a = t * sp + st.spin * 0.3; g.fillStyle = rgba(0.9, 1.3); g.beginPath(); g.arc(Math.cos(a) * R * k, Math.sin(a) * R * k * 0.24, 2.4, 0, 7); g.fill(); g.restore(); }
  // the scale: yours from the left, theirs from the right
  if (o.phase !== "rise") {
    const A = Math.PI * 0.84, span = Math.PI * 1.32, mid = A + span * Math.max(0.02, Math.min(0.98, st.scale)), rr = R * 1.24;
    g.lineWidth = Math.max(4, R * 0.045); g.lineCap = "butt";
    g.strokeStyle = "rgba(110,255,150,0.75)"; g.beginPath(); g.arc(cx, cy, rr, A, mid - 0.015); g.stroke();
    g.strokeStyle = "rgba(255,92,72,0.6)"; g.beginPath(); g.arc(cx, cy, rr, mid + 0.015, A + span); g.stroke();
    g.strokeStyle = "#fff6dc"; g.lineWidth = 2; g.beginPath(); g.moveTo(cx + Math.cos(mid) * rr * 0.95, cy + Math.sin(mid) * rr * 0.95); g.lineTo(cx + Math.cos(mid) * rr * 1.07, cy + Math.sin(mid) * rr * 1.07); g.stroke();
  }
  // the sphere: letters laid on a turning globe, brighter toward you, with an eye that follows the room
  const n = pts.length / 4, rise = o.phase === "rise" ? Math.min(1, age / 2.6) : 1, fs = Math.max(8, R * 0.105);
  g.font = `${fs}px ui-monospace, Menlo, monospace`; g.textAlign = "center"; g.textBaseline = "middle";
  const cs = Math.cos(st.spin), sn = Math.sin(st.spin), gx = st.gaze * 0.62, gy = 0.1, gz = Math.sqrt(1 - gx * gx - gy * gy);
  const buckets: Array<Array<[number, number, string, number]>> = [[], [], [], [], [], []];
  for (let i = 0; i < n; i++) {
    const px = pts[i * 4], y = pts[i * 4 + 1], pz = pts[i * 4 + 2], seed = pts[i * 4 + 3];
    const x = px * cs - pz * sn, z = px * sn + pz * cs;
    if (z < -0.55) continue;
    const k = Math.min(1, Math.max(0, (rise * 1.5 - seed * 0.5))), e = k * k * (3 - 2 * k), out = 1 + (1 - e) * (2.4 + seed * 3);
    const eye = x * gx + y * gy + z * gz; // 1 at the centre of its gaze
    const wave = st.talk * (0.05 * Math.sin(y * 9 - t * 14) + 0.04 * Math.sin(x * 7 + t * 11)) * (0.4 + 0.6 * Math.max(0, eye)) + (o.phase === "think" && !calm ? 0.06 * Math.sin(seed * 40 + t * 9) : 0);
    const q = R * out * (1 + wave), pupil = eye > 0.965, iris = eye > 0.86 && !pupil;
    let lum = pupil ? 0.02 : (0.16 + 0.5 * Math.max(0, z)) * (iris ? 2.1 : 1) * (0.75 + 0.25 * Math.sin(seed * 90 + t * 2)) * (0.25 + 0.75 * e);
    if (o.phase === "ruling") lum *= 1 + 1.4 * Math.exp(-age * 2);
    const w = 0.86 + 0.14 * z, flick = o.phase === "think" ? Math.floor(t * 14 + seed * 30) : Math.floor(seed * 400 + (seed > 0.93 ? t * 3 : 0));
    buckets[Math.max(0, Math.min(5, Math.floor(lum * 5.6)))].push([cx + x * q * w, cy - y * q * w, GLYPHS[flick % GLYPHS.length], 0]);
  }
  buckets.forEach((list, k) => { g.fillStyle = rgba([0.1, 0.24, 0.42, 0.62, 0.86, 1][k], k > 3 ? 1.25 : 1); for (const [x, y, ch] of list) g.fillText(ch, x, y); });
  // the light in its eye
  if (rise > 0.8) { const ex = cx + gx * R * 0.97, ey = cy - gy * R * 0.97, er = R * (0.13 + st.talk * 0.05 + (o.phase === "think" ? 0.03 * Math.sin(age * 9) : 0)); const eg = g.createRadialGradient(ex, ey, 0, ex, ey, er * 2.4); eg.addColorStop(0, "rgba(255,250,235,0.95)"); eg.addColorStop(0.25, rgba(0.9, 1.2)); eg.addColorStop(1, rgba(0)); g.fillStyle = eg; g.beginPath(); g.arc(ex, ey, er * 2.4, 0, 7); g.fill(); }
  // the ruling lands: a flash and rings going out across the room
  if (o.phase === "ruling") {
    if (!calm) { g.fillStyle = rgba(0.5 * Math.exp(-age * 5)); g.fillRect(0, 0, W, H); }
    for (let i = 0; i < 4; i++) { const a = age - i * 0.16; if (a <= 0 || a > 2.2) continue; g.strokeStyle = rgba(0.7 * (1 - a / 2.2)); g.lineWidth = 3 * (1 - a / 2.2) + 0.5; g.beginPath(); g.ellipse(cx, cy, R * (1.1 + a * 2.6), R * (1.1 + a * 2.6), 0, 0, 7); g.stroke(); g.beginPath(); g.ellipse(cx, floorY + 6, R * (1 + a * 5), R * (0.2 + a), 0, 0, 7); g.stroke(); }
  }
  g.globalCompositeOperation = "source-over";
}

export function HearingScene({ theCase, bench, me, onSay, onRule, onLeave, onDone, speak, hush }: {
  theCase: Case; bench: Bench; me: { portrait: string; name: string };
  /** what you said is written into the case */ onSay: (s: Statement) => void;
  /** the verdict lands: the money moves */ onRule: () => void;
  /** you walked out before the verdict */ onLeave: () => void; onDone: () => void;
  /** says a line aloud; returns about how many seconds it takes */ speak: (text: string, portrait: string, mood?: string) => number; hush: () => void;
}) {
  // the case and the bench as they stood when the hearing opened: nothing that moves meanwhile changes it
  const [c0] = useState(theCase), [b0] = useState(bench);
  const [phase, setPhase] = useState<Phase>("rise");
  const [i, setI] = useState(0);
  const [said, setSaid] = useState<Statement | null>(null);
  const [typed, setTyped] = useState("");
  const [showing, setShowing] = useState<Beat | null>(null);
  const beats = useMemo(() => hearingBeats(c0, b0, me), [c0, b0]); // eslint-disable-line react-hooks/exhaustive-deps
  const ruling = useMemo(() => (said ? rulingBeats({ ...c0, said }, b0) : null), [c0, b0, said]);
  const orb = useRef<Orb>({ phase: "rise", look: 0, talk: 0, scale: 0.5, won: null, since: performance.now() / 1000 });
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const line = useRef<{ done: boolean; finish: () => void }>({ done: true, finish: () => undefined });
  const ruled = useRef(false), cb = useRef({ onRule, onLeave, onDone, onSay, speak, hush }); cb.current = { onRule, onLeave, onDone, onSay, speak, hush };
  const small = typeof window !== "undefined" && (window.innerWidth < 640 || window.innerHeight < 520);
  const go = (p: Phase) => { orb.current.phase = p; orb.current.since = performance.now() / 1000; setPhase(p); };

  useEffect(() => {
    const el = canvas.current, g = el?.getContext("2d"); if (!el || !g) return;
    const n = small ? 620 : 1050, pts = new Float32Array(n * 4);
    for (let k = 0; k < n; k++) { const y = 1 - (2 * (k + 0.5)) / n, r = Math.sqrt(1 - y * y), a = k * 2.399963; pts.set([Math.cos(a) * r, y, Math.sin(a) * r, ((k * 7919) % 1000) / 1000], k * 4); }
    const st = { gaze: 0, talk: 0, scale: 0.5, col: [...TONE.amber] as number[], spin: 0, size: 1 };
    let raf = 0, last = performance.now() / 1000, W = 0, H = 0, hall: Hall;
    const fit = () => { const d = Math.min(small ? 1.5 : 1.25, window.devicePixelRatio || 1); W = el.clientWidth; H = el.clientHeight; el.width = W * d; el.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); hall = paintHall(W, H, H * FLOOR_Y, H * JUDGE_Y(W, H)); };
    fit(); window.addEventListener("resize", fit);
    const frame = () => { raf = requestAnimationFrame(frame); const t = performance.now() / 1000; if (t - last < 1 / 45) return; const dt = Math.min(0.1, t - last); last = t; drawCourt(g, W, H, t, orb.current, pts, st, dt, hall); };
    raf = requestAnimationFrame(frame); sfx.judgeRise();
    const up = window.setTimeout(() => go("talk"), 2700);
    return () => { cancelAnimationFrame(raf); window.clearTimeout(up); window.removeEventListener("resize", fit); cb.current.hush(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  /** Put a line on the floor: the eye turns to whoever speaks, the letters type as they talk. */
  const say = (b: Beat, after?: () => void) => {
    const o = orb.current; o.look = b.who === "you" ? -1 : b.who === "them" ? 1 : 0; o.scale = b.scale;
    if (b.who !== "judge" && showing?.portrait !== b.portrait) sfx.hologram();
    setShowing(b); setTyped("");
    const secs = b.empty ? 0 : cb.current.speak(b.text, b.portrait ?? "Judge", b.mood), step = Math.max(22, Math.min(70, (secs * 1000) / Math.max(1, b.text.length) || 30));
    let k = 0; line.current.done = false;
    const end = () => { window.clearInterval(iv); setTyped(b.text); o.talk = 0; line.current.done = true; after?.(); };
    const iv = window.setInterval(() => { k += 1; o.talk = b.who === "judge" ? 0.55 + 0.45 * Math.sin(k * 1.3) : 0; if (k >= b.text.length) end(); else setTyped(b.text.slice(0, k)); }, step);
    line.current.finish = () => { cb.current.hush(); end(); };
    return () => window.clearInterval(iv);
  };
  useEffect(() => { if (phase === "talk" && !said) return say(beats[i], i === beats.length - 1 ? () => go("choose") : undefined); }, [phase, i]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!said || !ruling) return;
    let stop = say(ruling.reply); const timers: number[] = [];
    timers.push(window.setTimeout(() => { stop(); cb.current.hush(); setShowing(null); orb.current.talk = 0; orb.current.look = 0; go("think"); for (let k = 0; k < 6; k++) timers.push(window.setTimeout(() => sfx.judgeThink(k), k * 620)); }, 3400));
    timers.push(window.setTimeout(() => { orb.current.won = ruling.won; go("ruling"); sfx.gavel(ruling.won); if (!ruled.current) { ruled.current = true; cb.current.onRule(); } timers.push(window.setTimeout(() => { stop = say(ruling.ruling); }, 900)); }, 7600));
    return () => { stop(); timers.forEach((x) => window.clearTimeout(x)); };
  }, [said]); // eslint-disable-line react-hooks/exhaustive-deps

  const next = () => {
    if (phase === "talk" && !said) { if (!line.current.done) line.current.finish(); else if (i < beats.length - 1) setI(i + 1); }
    else if (phase === "ruling" && line.current.done && showing) cb.current.onDone();
  };
  const choose = (s: Statement) => { if (said) return; sfx.click(); setSaid(s); cb.current.onSay(s); go("talk"); };
  const leave = () => { if (ruled.current) cb.current.onDone(); else { ruled.current = true; cb.current.onLeave(); } };
  const opts = statements(c0, b0).filter((o) => !c0.said || o.id === c0.said), [hot, setHot] = useState(0);
  const keys = useRef<(e: KeyboardEvent) => void>(() => undefined);
  keys.current = (e) => {
    const k = e.key.toLowerCase(); e.stopPropagation();
    if (k === "escape") { e.preventDefault(); leave(); return; }
    if (e.repeat) return;
    if (phase === "choose") {
      if (k === "arrowdown" || k === "s") setHot((h) => (h + 1) % opts.length); else if (k === "arrowup" || k === "w") setHot((h) => (h + opts.length - 1) % opts.length);
      else if (k === "enter" || k === "f" || k === " ") choose(opts[hot].id); else if (/^[1-3]$/.test(k)) choose(opts[Number(k) - 1].id); else return;
      e.preventDefault();
    } else if (k === "enter" || k === "f" || k === " ") { e.preventDefault(); next(); }
  };
  useEffect(() => { const on = (e: KeyboardEvent) => keys.current(e); window.addEventListener("keydown", on, true); return () => window.removeEventListener("keydown", on, true); }, []);

  const side = showing?.who === "you" ? "flex-start" : showing?.who === "them" ? "flex-end" : "center";
  const holo = showing && showing.who !== "judge" ? showing : null;
  const color = showing?.who === "judge" ? (orb.current.won === true ? "#7aff9e" : orb.current.won === false ? "#ff7a5e" : "#ffd08a") : showing?.who === "you" ? "#9ff0b4" : showing?.who === "them" ? "#ffa08c" : "#bfe9ff";
  const fs = small ? 7 : Math.max(7, Math.min(11, window.innerHeight * 0.0122));
  return (
    <div data-testid="hearing" data-ui-modal="" role="dialog" aria-label="Shadow Court" onClick={next} style={{ position: "absolute", inset: 0, zIndex: 80, background: "#04050a", overflow: "hidden", fontFamily: "ui-monospace, Menlo, monospace", cursor: "pointer", userSelect: "none" }}>
      <style>{`@keyframes sc-holo{0%{opacity:0;transform:scaleY(.02);filter:brightness(4)}55%{opacity:1;transform:scaleY(1.05)}100%{opacity:1;transform:none;filter:none}}@keyframes sc-flick{0%,96%,100%{opacity:.92}97%{opacity:.5}98%{opacity:1}}@keyframes sc-in{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}@keyframes sc-verdict{0%{opacity:0;letter-spacing:1.4em;filter:blur(6px)}100%{opacity:1;letter-spacing:.32em;filter:none}}@media (prefers-reduced-motion:reduce){[data-testid=hearing] *{animation-duration:.01s!important;animation-iteration-count:1!important}}`}</style>
      <canvas ref={canvas} style={{ position: "absolute", inset: 0, width: "100%", height: "100%" }} aria-hidden="true" />
      <div style={{ position: "absolute", left: 14, right: 14, top: "calc(env(safe-area-inset-top) + 12px)", display: "flex", alignItems: "flex-start", gap: 12, color: "#c9a062", fontSize: 11, letterSpacing: "0.18em" }}>
        <div style={{ flex: 1, lineHeight: 1.6 }}><div style={{ color: "#ffd08a", letterSpacing: "0.3em" }}>SHADOW COURT</div><div data-testid="hearing-case">{caseLine(c0)}</div></div>
        <button type="button" data-testid="hearing-leave" onClick={(e) => { e.stopPropagation(); leave(); }} style={{ background: "#06070c", color: "#ffb347", border: "1px solid #6b5433", padding: "0 14px", minHeight: 40, fontFamily: "inherit", fontSize: 11, letterSpacing: "0.15em" }}>{phase === "ruling" ? "CLOSE" : "LEAVE"}</button>
      </div>
      {holo && (
        <div key={`${holo.portrait}-${i}`} style={{ position: "absolute", left: small ? 0 : "8%", right: small ? 0 : "8%", bottom: small ? "calc(25% + 10px)" : "23%", display: "flex", justifyContent: side, pointerEvents: "none" }}>
          <div style={{ position: "relative", animation: "sc-holo .5s ease-out both", transformOrigin: "50% 100%" }} data-testid="hearing-holo">
            {holo.empty
              ? <div style={{ width: fs * 26, height: fs * 20, border: "1px dashed #6fb4d888", color: "#7fb8d0", display: "grid", placeItems: "center", fontSize: 12, letterSpacing: "0.3em" }}>NOBODY</div>
              : <div style={{ animation: "sc-flick 3.4s linear infinite", filter: `brightness(1.55) saturate(1.15) drop-shadow(0 0 12px ${color}66)`, background: "radial-gradient(ellipse at 50% 55%, rgba(5,6,16,.92) 30%, rgba(5,6,16,.6) 55%, transparent 72%)" }}><PortraitArt portrait={holo.portrait ?? "Visitor"} mood={holo.mood ?? "professional"} typedText={typed} fs={fs} look={side === "flex-start" ? 1 : side === "flex-end" ? -1 : 0} /></div>}
            <div style={{ position: "absolute", inset: 0, background: `repeating-linear-gradient(0deg, transparent 0 3px, ${color}14 3px 4px)`, mixBlendMode: "screen" }} />
            <div style={{ height: 2, background: color, boxShadow: `0 0 18px 5px ${color}88` }} />
          </div>
        </div>
      )}
      {phase === "ruling" && ruling && (
        <div data-testid="hearing-verdict" style={{ position: "absolute", left: 0, right: 0, top: small ? "48%" : "57%", textAlign: "center", color: ruling.won ? "#8dffac" : "#ff8a70", fontSize: small ? 26 : 44, fontWeight: 700, animation: "sc-verdict .9s cubic-bezier(.2,.8,.2,1) both", textShadow: `0 0 26px ${ruling.won ? "#35ff6a" : "#ff3a20"}` }}>
          {ruling.won ? "YOU WIN" : "YOU LOSE"}
        </div>
      )}
      <div style={{ position: "absolute", left: 0, right: 0, bottom: "calc(env(safe-area-inset-bottom) + 16px)", display: "flex", justifyContent: "center", padding: "0 14px" }}>
        {phase === "choose" ? (
          <div style={{ width: "min(620px, 100%)", display: "grid", gap: 8, animation: "sc-in .35s ease-out both" }} data-testid="hearing-choices" onClick={(e) => e.stopPropagation()}>
            {opts.map((o, k) => (
              <button key={o.id} type="button" data-testid={`hearing-say-${o.id}`} onPointerEnter={() => setHot(k)} onClick={() => choose(o.id)} style={{ textAlign: "left", background: hot === k ? "#1c1408" : "#06070cee", color: "#ffd9a0", border: `1px solid ${hot === k ? "#ffb347" : "#6b5433"}`, padding: "10px 14px", minHeight: 48, fontFamily: "inherit", fontSize: 14, cursor: "pointer" }}>
                {o.label}<div style={{ color: "#a8864f", fontSize: 10, letterSpacing: "0.15em", marginTop: 3 }}>{o.note}</div>
              </button>
            ))}
          </div>
        ) : showing && phase !== "think" ? (
          <div style={{ width: "min(720px, 100%)", minHeight: small ? 96 : 104, background: "linear-gradient(180deg,#06070cd8,#06070cf4)", borderTop: `1px solid ${color}`, padding: "12px 16px" }} data-testid="hearing-line">
            <div style={{ color, fontSize: 11, letterSpacing: "0.3em", marginBottom: 6 }}>{showing.name}</div>
            <div style={{ color: "#fff0d4", fontSize: small ? 15 : 18, lineHeight: 1.45 }}>{typed}<span style={{ opacity: line.current.done ? 0 : 1 }}>▌</span></div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
