import { useEffect, useRef, useState } from "react";

// Talking nearby (user, Dec 18: proximity chat with transcripts above heads). A slim line at the bottom of the screen:
// type, Enter says it out loud (people within range see it over your head), Esc closes. The last few lines heard stay
// above it while it is open.
export function ChatBox({ open, log, onSend, onClose }: { open: boolean; log: Array<{ name: string; text: string }>; onSend: (text: string) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (open) window.setTimeout(() => ref.current?.focus(), 30); }, [open]);
  if (!open) return null;
  return (
    <div data-testid="panel-chat" className="pointer-events-auto absolute z-40" style={{ left: "50%", transform: "translateX(-50%)", bottom: "calc(env(safe-area-inset-bottom, 0px) + 150px)", width: "min(420px, calc(100vw - 32px))", fontFamily: "ui-monospace, monospace" }}>
      {log.length > 0 && (
        <div style={{ background: "rgba(0,0,0,.78)", border: "1px solid #3a3320", borderBottom: "none", padding: "6px 8px", maxHeight: 120, overflowY: "auto", fontSize: 12, color: "#e9e1cc" }}>
          {log.slice(-6).map((l, i) => <div key={i}><span style={{ color: l.name === "YOU" ? "#f5c542" : "#16e6ff" }}>{l.name}</span> {l.text}</div>)}
        </div>
      )}
      <form onSubmit={(e) => { e.preventDefault(); const t = text.trim(); if (t) onSend(t); setText(""); }} style={{ display: "flex", gap: 6, background: "#000", border: "1px solid #f5c542", padding: 6 }}>
        <input ref={ref} data-testid="input-chat" value={text} maxLength={140} onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") onClose(); }}
          placeholder="SAY SOMETHING (NEARBY HEAR IT)" style={{ flex: 1, minWidth: 0, background: "#000", color: "#f5efe0", border: "none", outline: "none", fontSize: 14 }} />
        <button type="submit" data-testid="button-chat-send" style={{ background: "#111", color: "#f5c542", border: "1px solid #f5c542", padding: "4px 10px", fontSize: 12 }}>SAY</button>
        <button type="button" onClick={onClose} data-testid="button-chat-close" style={{ background: "#111", color: "#aaa", border: "1px solid #444", padding: "4px 8px", fontSize: 12 }}>✕</button>
      </form>
    </div>
  );
}
