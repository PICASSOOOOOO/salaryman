import { useEffect, useState } from "react";
import { buildPortrait, MOOD_COLOR, PORTRAITS, PORTRAIT_W } from "../data/portraits";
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

function PortraitArt({ portrait, mood }: { portrait: string; mood: Expression }) {
  const [blink, setBlink] = useState(false);
  useEffect(() => {
    // both eyes blink together; the head itself never moves
    let off: number | undefined;
    const timer = window.setInterval(() => { setBlink(true); off = window.setTimeout(() => setBlink(false), 160); }, 3600);
    return () => { window.clearInterval(timer); if (off) window.clearTimeout(off); };
  }, []);
  const spec = PORTRAITS[portrait] ?? PORTRAITS.Visitor;
  const grid = buildPortrait(spec, mood, blink);
  // zoomed in: the bust fills the screen width
  const size = `max(7px, min(calc(min(100vw, 520px) / ${PORTRAIT_W} / 0.6), calc((100vh - 440px) / 26)))`;
  return (
    <pre data-testid="dialogue-portrait" aria-hidden="true" style={{ fontSize: size, lineHeight: 1, margin: 0, letterSpacing: 0, fontFamily: "ui-monospace, Menlo, monospace" }}>
      {grid.map((row: Cell[], y) => (
        <div key={y} style={{ whiteSpace: "pre", height: "1em" }}>
          {row.map((c, x) => <span key={x} style={{ color: c.color }}>{c.ch}</span>)}
        </div>
      ))}
    </pre>
  );
}

/** A visual-novel style conversation: a big shaded portrait, the line in the speaker's mood colour, and the player's replies. */
export function DialogueScene({ title, portrait, mood, typedText, replies, stats, onReply, onClose }: Props) {
  const color = MOOD_COLOR[mood];
  return (
    <div
      data-testid="panel-dialogue"
      className="absolute inset-0 z-30 flex flex-col items-center"
      style={{ background: "rgba(3,4,10,0.94)", color }}
    >
      <button type="button" data-testid="button-close-interaction" onClick={onClose} aria-label="Close conversation"
        style={{ position: "absolute", right: 12, top: 12, minHeight: 44, minWidth: 44, fontSize: 24, color }}>×</button>
      <div style={{ flex: "1 1 auto", display: "flex", alignItems: "flex-start", justifyContent: "center", overflow: "hidden", width: "100%", paddingTop: 44 }}>
        <PortraitArt portrait={portrait} mood={mood} />
      </div>
      <div style={{ width: "min(560px, 100%)", padding: "0 16px calc(env(safe-area-inset-bottom, 0px) + 20px)", fontFamily: "ui-monospace, Menlo, monospace" }}>
        <div style={{ border: `1px solid ${color}`, background: "#070810", padding: "12px 14px" }}>
          <div style={{ fontSize: 12, letterSpacing: "0.22em", marginBottom: 8, opacity: 0.9 }}>{title}</div>
          <p data-testid="text-dialogue" style={{ fontSize: 17, lineHeight: 1.55, margin: 0, minHeight: 78, color: "#f6efe0" }}>
            {typedText}
            <span style={{ color }} className="animate-pulse">▌</span>
          </p>
        </div>
        <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
          {replies.map((r, i) => {
            const ok = meets(stats, r.need);
            return (
              <button
                key={r.label}
                type="button"
                data-testid={`button-reply-${i}`}
                disabled={!ok}
                onClick={() => { sfx.click(); onReply(i); }}
                style={{ textAlign: "left", minHeight: 46, padding: "10px 14px", fontSize: 15, background: "#0c0e1a", border: `1px solid ${ok ? "#ffb34780" : "#5a2a2a"}`, color: ok ? "#ffd8a0" : "#7a5a5a" }}
              >
                {r.need && <span style={{ color: ok ? "#9be38d" : "#ff6b5a" }}>[{STAT_LABEL[r.need.stat]} {r.need.min}] </span>}
                ▸ {r.label}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
