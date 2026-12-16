import { useEffect, useRef, useState } from "react";
import { blinkAmount, buildPortrait, MOOD_COLOR, personalityFor, PORTRAITS, PORTRAIT_W } from "../data/portraits";
import type { Cell, Expression } from "../data/portraits";
import { sfx } from "../audio/sfx";
import { meets, STAT_LABEL } from "../data/stats";
import type { Stats, StatKey } from "../data/stats";

type Props = {
  title: string;
  portrait: string;
  mood: Expression;
  typedText: string;
  replies: { label: string; next: string | null; need?: { stat: StatKey; min: number } }[];
  stats: Stats;
  onReply: (index: number) => void;
  onClose: () => void;
};

function PortraitArt({ portrait, mood, typedText }: { portrait: string; mood: Expression; typedText: string }) {
  const [frame, setFrame] = useState({ t: 0, blink: 0, gaze: 0, talk: false });
  const textRef = useRef({ text: typedText, at: 0 });
  if (textRef.current.text !== typedText) textRef.current = { text: typedText, at: performance.now() };
  const spec = PORTRAITS[portrait] ?? PORTRAITS.Visitor;
  const me = personalityFor(portrait, mood);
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
        nextGlance = now + me.glanceEveryMs * (0.5 + Math.random());
      }
      setFrame({ t: (now - start) / 1000, blink: blinkAmount(now - blinkAt), gaze, talk: now - textRef.current.at < 260 });
    }, 90);
    return () => window.clearInterval(timer);
  }, [portrait, mood, me.blinkEveryMs, me.glanceEveryMs, me.doubleBlink]);
  const grid = buildPortrait(spec, mood, frame.blink, { t: frame.t, sway: me.swayAmp, gaze: frame.gaze, talk: frame.talk, talkPhase: frame.t });
  // zoomed in: the bust fills the screen width
  const size = `max(6px, min(calc(min(100vw, 520px) / ${PORTRAIT_W} / 0.6), calc((100vh - 350px) / 36)))`;
  return (
    <pre data-testid="dialogue-portrait" aria-hidden="true" style={{ fontSize: size, lineHeight: 1, margin: 0, letterSpacing: 0, fontFamily: "ui-monospace, Menlo, monospace" }}>
      {grid.map((row: Cell[], y) => {
        // merge neighbouring cells of one colour into a single run so the animation stays light on a phone
        const runs: Array<{ color: string; text: string }> = [];
        for (const c of row) {
          const last = runs[runs.length - 1];
          if (last && last.color === c.color) last.text += c.ch; else runs.push({ color: c.color, text: c.ch });
        }
        return (
          <div key={y} style={{ whiteSpace: "pre", height: "1em" }}>
            {runs.map((r, i) => <span key={i} style={{ color: r.color }}>{r.text}</span>)}
          </div>
        );
      })}
    </pre>
  );
}

/** A visual-novel style conversation: a big shaded portrait, the line in the speaker's mood colour, and the player's replies. */
export function DialogueScene({ title, portrait, mood, typedText, replies, stats, onReply, onClose }: Props) {
  const color = MOOD_COLOR[mood];
  const [sel, setSel] = useState(0);
  const selRef = useRef(0);
  selRef.current = sel;
  useEffect(() => { setSel(0); }, [replies]);
  // keyboard, like a terminal: up/down (or W/S) move, Enter picks, 1-9 pick directly, Y is the first answer and N the last, Esc closes
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const n = replies.length;
      const pick = (i: number) => { if (i >= 0 && i < n && meets(stats, replies[i].need)) { sfx.click(); onReply(i); } };
      let used = true;
      if (e.code === "ArrowDown" || e.code === "KeyS") setSel((v) => (v + 1) % n);
      else if (e.code === "ArrowUp" || e.code === "KeyW") setSel((v) => (v + n - 1) % n);
      else if (e.code === "Enter" || e.code === "NumpadEnter") pick(selRef.current);
      else if (e.code === "KeyY") pick(0);
      else if (e.code === "KeyN") pick(n - 1);
      else if (/^Digit[1-9]$/.test(e.code)) pick(Number(e.code.slice(5)) - 1);
      else if (e.code === "Escape") onClose();
      else used = false;
      if (used) { e.preventDefault(); e.stopImmediatePropagation(); }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [replies, stats, onReply, onClose]);
  return (
    <div
      data-testid="panel-dialogue"
      className="absolute inset-0 z-30 flex flex-col items-center"
      style={{ background: "rgba(3,4,10,0.94)", color }}
    >
      <button type="button" data-testid="button-close-interaction" onClick={onClose} aria-label="Close conversation"
        style={{ position: "absolute", right: 12, top: 12, minHeight: 44, minWidth: 44, fontSize: 24, color }}>×</button>
      <div style={{ flex: "1 1 auto", display: "flex", alignItems: "flex-start", justifyContent: "center", overflow: "hidden", width: "100%", paddingTop: 36, minHeight: 0 }}>
        <PortraitArt portrait={portrait} mood={mood} typedText={typedText} />
      </div>
      <div style={{ width: "min(560px, 100%)", padding: "0 16px calc(env(safe-area-inset-bottom, 0px) + 20px)", fontFamily: "ui-monospace, Menlo, monospace" }}>
        <div style={{ background: "transparent", padding: "12px 4px" }}>
          <div style={{ fontSize: 12, letterSpacing: "0.22em", marginBottom: 8, opacity: 0.9 }}>{title}</div>
          <p data-testid="text-dialogue" style={{ fontSize: 17, lineHeight: 1.55, margin: 0, minHeight: "clamp(48px, 9vh, 78px)", color: "#f6efe0" }}>
            {typedText}
            <span style={{ color }} className="animate-pulse">▌</span>
          </p>
        </div>
        <div style={{ display: "grid", gap: 6, marginTop: 6 }}>
          {replies.map((r, i) => {
            const ok = meets(stats, r.need);
            return (
              <button
                key={r.label}
                type="button"
                data-testid={`button-reply-${i}`}
                disabled={!ok}
                onClick={() => { sfx.click(); onReply(i); }}
                style={{ textAlign: "left", minHeight: "clamp(34px, 6.5vh, 46px)", padding: "6px 14px", fontSize: 15, background: i === sel ? "rgba(255,179,71,0.22)" : "rgba(255,179,71,0.07)", border: "none", outline: i === sel ? "1px solid #ffb347" : "none", color: ok ? "#ffd8a0" : "#7a5a5a" }}
              >
                {r.need && <span style={{ color: ok ? "#9be38d" : "#ff6b5a" }}>[{STAT_LABEL[r.need.stat]} {r.need.min}] </span>}
                {i === sel ? "▶" : "▸"} {r.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
