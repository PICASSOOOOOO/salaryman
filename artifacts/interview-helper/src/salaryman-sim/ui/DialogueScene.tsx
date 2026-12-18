import { useEffect, useRef, useState } from "react";
import { isTyping } from "./typing";
import { useDevice } from "./device";
import { blinkAmount, buildPortrait, MOOD_COLOR, personalityFor, PORTRAITS, PORTRAIT_H, PORTRAIT_W } from "../data/portraits";
import type { Cell, Expression } from "../data/portraits";
import { sfx } from "../audio/sfx";
import { meets, STAT_LABEL } from "../data/stats";
import type { Stats, StatKey } from "../data/stats";

type Props = {
  title: string;
  portrait: string;
  mood: Expression;
  typedText: string;
  replies: { label: string; next: string | null; need?: { stat: StatKey; min: number }; tag?: string }[];
  stats: Stats;
  onReply: (index: number) => void;
  onClose: () => void;
  /** The whole line, so Enter, Space or a tap can finish it at once. */
  fullText?: string;
  onSkip?: () => void;
  /** Other people in the same conversation: they take the other corners. */
  others?: { portrait: string; mood: Expression; title?: string }[];
};

/** Window size, so the portraits can fill the corners of any screen. */
function useViewport() {
  const [vp, setVp] = useState(() => ({ w: window.innerWidth, h: window.innerHeight }));
  useEffect(() => {
    const on = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return vp;
}

/** Where the pointer is across the screen (-1 left .. 1 right), so the portraits look at you. */
function usePointerLook() {
  const [look, setLook] = useState(0);
  useEffect(() => {
    const on = (e: PointerEvent) => setLook(Math.max(-1, Math.min(1, (e.clientX / window.innerWidth - 0.5) * 2)));
    window.addEventListener("pointermove", on);
    return () => window.removeEventListener("pointermove", on);
  }, []);
  return look;
}

export function PortraitArt({ portrait, mood, typedText, fs, look, quiet }: { portrait: string; mood: Expression; typedText: string; fs: number; look: number; quiet?: boolean }) {
  const [frame, setFrame] = useState({ t: 0, blink: 0, gaze: 0, talk: false });
  const textRef = useRef({ text: typedText, at: 0 });
  if (textRef.current.text !== typedText) textRef.current = { text: typedText, at: performance.now() };
  const spec = PORTRAITS[portrait] ?? PORTRAITS.Visitor;
  const me = personalityFor(portrait, mood);
  const lookRef = useRef(look);
  lookRef.current = look;
  useEffect(() => {
    // each person blinks on their own rhythm (sometimes twice), glances about, and moves their mouth while talking
    const start = performance.now();
    let nextBlink = start + 900 + Math.random() * me.blinkEveryMs;
    let blinkAt = -1e9;
    let nextGlance = start + me.glanceEveryMs;
    let gaze = 0;
    const timer = window.setInterval(() => {
      const now = performance.now();
      if (now >= nextBlink) {
        blinkAt = now;
        nextBlink = now + (Math.random() < me.doubleBlink ? 380 : me.blinkEveryMs * (0.6 + Math.random() * 0.8));
      }
      if (now >= nextGlance) {
        gaze = [-1, 0, 0, 1][Math.floor(Math.random() * 4)];
        lookRef.current = 0;
        nextGlance = now + me.glanceEveryMs * (0.5 + Math.random());
      }
      setFrame({ t: (now - start) / 1000, blink: blinkAmount(now - blinkAt), gaze, talk: now - textRef.current.at < 260 });
    }, 90);
    return () => window.clearInterval(timer);
  }, [portrait, mood, me.blinkEveryMs, me.glanceEveryMs, me.doubleBlink]);
  const grid = buildPortrait(spec, mood, frame.blink, { t: frame.t, sway: me.swayAmp, gaze: Math.abs(look) > 0.35 ? Math.sign(look) : frame.gaze, talk: frame.talk && !quiet, talkPhase: frame.t });
  // leans toward you while they talk and settles when they stop; shifts a little with where you point
  const lean = frame.talk && !quiet ? 1.012 : 1;
  const shift = look * -6;
  return (
    <pre data-testid="dialogue-portrait" aria-hidden="true" style={{ fontSize: fs, lineHeight: SQUASH, margin: 0, letterSpacing: 0, fontFamily: "ui-monospace, Menlo, monospace", transform: `translateX(${shift}px) scale(${lean})`, transformOrigin: "50% 100%", transition: "transform 0.6s ease-out", backgroundColor: "transparent" }}>
      {grid.map((row: Cell[], y) => {
        // merge neighbouring cells of one colour into a single run so the animation stays light on a phone
        const runs: Array<{ color: string; text: string }> = [];
        for (const c of row) {
          const last = runs[runs.length - 1];
          if (last && last.color === c.color) last.text += c.ch; else runs.push({ color: c.color, text: c.ch });
        }
        return (
          <div key={y} style={{ whiteSpace: "pre", height: `${SQUASH}em` }}>
            {runs.map((r, i) => <span key={i} style={{ color: r.color }}>{r.text}</span>)}
          </div>
        );
      })}
    </pre>
  );
}

/** Text cells are taller than wide; rows are packed closer so faces keep real proportions. */
const SQUASH = 0.6;
/** The face melts into the dialogue: it fades out toward the text instead of sitting in a box. */
const FADE_RIGHT = "linear-gradient(to right, #000 62%, transparent 100%)";
const FADE_DOWN = "linear-gradient(to bottom, #000 70%, transparent 100%)";

/** A visual-novel style conversation: a big shaded portrait, the line in the speaker's mood colour, and the player's replies. */
export function DialogueScene({ title, portrait, mood, typedText, replies, stats, onReply, onClose, others = [], fullText, onSkip }: Props) {
  const typing = !!fullText && typedText.length < fullText.length;
  const vp = useViewport();
  const look = usePointerLook();
  // side by side on desktop and on any landscape screen, so the text never sits over the face
  const device = useDevice();
  // desktop: portrait left, text right. phone: stacked when held upright, side by side when turned
  const wide = device === "desktop" || vp.w > vp.h * 1.15;
  const big = device === "desktop";
  // the speaker fills the left corner (top-left on a phone); anyone else takes the right corner
  const fsMain = Math.max(6, wide ? Math.min((vp.h * 0.94) / (PORTRAIT_H * SQUASH), (vp.w * 0.46) / (PORTRAIT_W * 0.6)) : Math.min((vp.h * 0.42) / (PORTRAIT_H * SQUASH), (vp.w * 0.98) / (PORTRAIT_W * 0.6)));
  const fsOther = fsMain * 0.62;
  const color = MOOD_COLOR[mood];
  const [sel, setSel] = useState(0);
  const selRef = useRef(0);
  selRef.current = sel;
  useEffect(() => { setSel(0); }, [replies]);
  // keyboard, like a terminal: up/down (or W/S) move, Enter picks, 1-9 pick directly, Y is the first answer and N the last, Esc closes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      const n = replies.length;
      const pick = (i: number) => { if (i >= 0 && i < n && meets(stats, replies[i].need)) { sfx.click(); onReply(i); } };
      let used = true;
      if (e.code === "ArrowDown" || e.code === "KeyS") setSel((v) => (v + 1) % n);
      else if (e.code === "ArrowUp" || e.code === "KeyW") setSel((v) => (v + n - 1) % n);
      else if ((e.code === "Enter" || e.code === "NumpadEnter" || e.code === "Space" || (e.code === "KeyF" && !e.repeat)) && typing) onSkip?.();
      // F works as Enter in conversations and menus (user, Dec 18)
      else if (e.code === "Enter" || e.code === "NumpadEnter" || (e.code === "KeyF" && !e.repeat)) pick(selRef.current);
      else if (e.code === "KeyY") pick(0);
      else if (e.code === "KeyN") pick(n - 1);
      else if (/^Digit[1-9]$/.test(e.code)) pick(Number(e.code.slice(5)) - 1);
      else if (e.code === "Escape") onClose();
      else used = false;
      if (used) { e.preventDefault(); e.stopImmediatePropagation(); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [replies, stats, onReply, onClose, typing, onSkip]);
  return (
    <div
      data-testid="panel-dialogue"
      className="absolute inset-0 z-30"
      style={{ background: "#03040a", color, overflow: "hidden" }}
    >
      <button type="button" data-testid="button-close-interaction" onClick={onClose} aria-label="Close conversation"
        style={{ position: "absolute", right: 12, top: 12, minHeight: 44, minWidth: 44, fontSize: 24, color, zIndex: 5, background: "transparent", border: "none" }}>×</button>
      <div style={{ position: "absolute", left: wide ? 0 : "50%", top: wide ? undefined : 0, bottom: wide ? 0 : undefined, transform: wide ? undefined : "translateX(-50%)", pointerEvents: "none", opacity: 0.97, ...(wide ? { WebkitMaskImage: FADE_RIGHT, maskImage: FADE_RIGHT } : { WebkitMaskImage: FADE_DOWN, maskImage: FADE_DOWN }) }}>
        <PortraitArt portrait={portrait} mood={mood} typedText={typedText} fs={fsMain} look={look} />
      </div>
      {others.length > 0 && (
        <div style={{ position: "absolute", right: 0, top: wide ? undefined : 48, bottom: wide ? 0 : undefined, display: "flex", pointerEvents: "none", opacity: 0.9 }}>
          {others.slice(0, 2).map((o, i) => <PortraitArt key={i} portrait={o.portrait} mood={o.mood} typedText="" fs={fsOther} look={-look} quiet />)}
        </div>
      )}
      <div style={{ position: "absolute", right: 0, bottom: 0, top: wide ? 0 : undefined, left: wide ? "38%" : 0, display: "flex", flexDirection: "column", justifyContent: "flex-end", padding: wide ? "0 28px calc(env(safe-area-inset-bottom, 0px) + 28px) 0" : "0 16px calc(env(safe-area-inset-bottom, 0px) + 16px)", fontFamily: "ui-monospace, Menlo, monospace", background: wide ? "linear-gradient(to right, rgba(3,4,10,0), rgba(3,4,10,0.55) 22%, rgba(3,4,10,0.55))" : "linear-gradient(to top, #03040a 70%, rgba(3,4,10,0))" }}>
        <div style={{ width: "100%", maxWidth: big ? 680 : 560, marginLeft: wide ? "auto" : 0, marginRight: wide ? 0 : "auto" }}>
          <div style={{ padding: "12px 4px" }}>
            <div style={{ fontSize: 12, letterSpacing: "0.22em", marginBottom: 8, opacity: 0.9 }}>{title}</div>
            <p data-testid="text-dialogue" onClick={() => { if (typing) onSkip?.(); }} style={{ cursor: typing ? "pointer" : undefined,  fontSize: big ? 21 : 17, lineHeight: 1.55, margin: 0, minHeight: "clamp(48px, 9vh, 78px)", color: "#f6efe0" }}>
              {typedText}
              <span style={{ color }} className="animate-pulse">▌</span>
            </p>
          </div>
          <div style={{ display: "grid", gap: 6, marginTop: 6, maxHeight: "min(46dvh, 360px)", overflowY: "auto", overscrollBehavior: "contain" }}>
            {replies.map((r, i) => {
              const ok = meets(stats, r.need);
              return (
                <button
                  key={r.label}
                  type="button"
                  data-testid={`button-reply-${i}`}
                  disabled={!ok}
                  onClick={() => { sfx.click(); onReply(i); }}
                  style={{ textAlign: "left", minHeight: "clamp(34px, 6.5vh, 46px)", padding: big ? "8px 16px" : "6px 14px", fontSize: big ? 17 : 15, background: i === sel ? "#2a1d0a" : "#0b0a10", border: "none", outline: i === sel ? "1px solid #ffb347" : "none", color: ok ? "#ffd8a0" : "#7a5a5a" }}
                >
                  {r.tag && <span style={{ color: "#16e6ff" }}>[{r.tag}] </span>}
                  {r.need && <span style={{ color: ok ? "#9be38d" : "#ff6b5a" }}>[{STAT_LABEL[r.need.stat]} {r.need.min}{ok ? "" : ` · YOU HAVE ${stats?.[r.need.stat] ?? 0}`}] </span>}
                  {ok ? (i === sel ? "▶" : "▸") : "🔒"} <span style={ok ? undefined : { textDecoration: "line-through", opacity: 0.6 }}>{r.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
