import { useEffect, useRef, useState } from "react";
import { checkAnswer, type Challenge } from "../data/challenges";
import { sfx } from "../audio/sfx";
import { AsciiFrame } from "./AsciiFrame";

type Props = { challenge: Challenge; /** what solving it pays on top, if anything */ bonus?: number; onDone: (solved: boolean) => void };
const amber = "#ffb347";

/** A terminal prompt: type the answer and press Enter. Three tries. Solving pays a bonus in cold hard fiat. */
export function TerminalChallenge({ challenge, bonus, onDone }: Props) {
  const [text, setText] = useState("");
  const [left, setLeft] = useState(challenge.tries);
  const [log, setLog] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  useEffect(() => { inputRef.current?.focus(); }, []);
  const submit = () => {
    if (!text.trim()) return;
    if (checkAnswer(challenge, text)) { sfx.coin(); onDone(true); return; }
    sfx.deny();
    const rest = left - 1;
    setLeft(rest);
    setLog((l) => [...l, `> ${text}`, "ACCESS DENIED"]);
    setText("");
    if (rest <= 0) onDone(false);
    else if (rest === 1) setLog((l) => [...l, `HINT: ${challenge.hint}`]);
  };
  return (
    <div data-testid="panel-challenge" className="absolute inset-0 z-40 flex items-end justify-center sm:items-center" style={{ background: "rgba(0,0,0,0.9)", color: amber }}
      onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Escape") onDone(false); }}>
      <AsciiFrame title="TERMINAL" className="w-[min(420px,calc(100%-16px))] font-mono text-sm" style={{ marginBottom: "calc(env(safe-area-inset-bottom, 0px) + 8px)" }}>
        <div className="mb-2 text-[10px] tracking-[0.3em] text-[#a8864f]">{bonus ? `BONUS ƒ${bonus} · ` : ""}{left} {left === 1 ? "TRY" : "TRIES"}</div>
        {challenge.prompt.map((line) => <div key={line}>{line}</div>)}
        {log.map((line, i) => <div key={i} style={{ color: line === "ACCESS DENIED" ? "#ff6b5a" : "#a8864f" }}>{line}</div>)}
        <div className="mt-2 flex items-center gap-2">
          <span>&gt;</span>
          <input ref={inputRef} data-testid="input-challenge" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") submit(); }}
            autoCapitalize="off" autoCorrect="off" spellCheck={false} className="min-w-0 flex-1 bg-transparent outline-none" style={{ color: "#f6efe0", caretColor: amber }} />
        </div>
      </AsciiFrame>
    </div>
  );
}
