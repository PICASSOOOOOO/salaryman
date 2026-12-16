import { useEffect, useState } from "react";
import { LOOKS } from "../render/LobbyScene3D";
import { PersonPreview3D } from "../render/PersonPreview3D";
import { DialogueScene } from "./DialogueScene";
import { ONBOARDING_INTRO, ONBOARDING_KIT, ONBOARDING_PROLOGUE, hasSeenIntro, markIntroSeen, shouldPlayIntro } from "../data/onboarding";
import type { Dialogue } from "../data/dialogues";
import { PLAYER_START_STATS } from "../data/stats";
import { sfx } from "../audio/sfx";
import type { Employment } from "../data/employment";

type Character = "boy" | "girl";
type Phase = "prologue" | "intro" | "choose" | "work" | "kit";
const amber = "#ffb347";

function useTyped(text: string) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    const t = window.setInterval(() => setN((v) => { if (v >= text.length) { window.clearInterval(t); return v; } if (v % 2 === 0) sfx.blip(1.1); return v + 1; }), 22);
    return () => window.clearInterval(t);
  }, [text]);
  return text.slice(0, n);
}

/** A short scripted conversation from data; `done` fires when a reply ends it. */
function Scripted({ script, done }: { script: Dialogue; done: () => void }) {
  const [node, setNode] = useState("start");
  const n = script.nodes[node];
  const typed = useTyped(n.text);
  return (
    <DialogueScene
      title={script.title}
      portrait={script.portrait}
      mood={n.mood}
      typedText={typed}
      replies={n.replies}
      stats={PLAYER_START_STATS}
      onReply={(i) => { const next = n.replies[i].next; if (next === null) done(); else setNode(next); }}
      onClose={done}
    />
  );
}

const CARD: Record<Character, { name: string; line: string }> = {
  boy: { name: "SALARYMAN", line: "Formal dress, trousers, tie." },
  girl: { name: "SALARYWOMAN", line: "Formal dress, skirt, briefcase." },
};

/** First thing a player sees: registration at Reception, then pick who walks into the tower. Same 3D ASCII look as the game. */
export function Onboarding({ onChoose, employments = [] }: { onChoose: (c: Character, e: Employment | null) => void; employments?: Employment[] }) {
  const [returning] = useState(() => hasSeenIntro());
  const [phase, setPhase] = useState<Phase>(() => (shouldPlayIntro() ? "prologue" : "choose"));
  const [pick, setPick] = useState<Character>("boy");
  const [chosen, setChosen] = useState<Character | null>(null);
  const [job, setJob] = useState<Employment | null>(null);
  const finish = (c: Character, e: Employment | null) => { markIntroSeen(); onChoose(c, e); };

  const wrap = "salaryman-sim select-none [-webkit-touch-callout:none] [-webkit-user-select:none] [-webkit-tap-highlight-color:transparent] fixed inset-0 z-[70] overflow-hidden bg-black font-mono";

  if (phase === "prologue") {
    return (
      <main data-testid="salaryman-sim-intro" className={`${wrap} flex items-center justify-center`}>
        <div data-testid="panel-prologue" className="mx-auto w-full max-w-md space-y-5 p-6 text-center font-mono text-base leading-relaxed text-[#ffb347]">
          {ONBOARDING_PROLOGUE.map((line, i) => <p key={line} className={i === 0 ? "text-xl tracking-[0.2em]" : ""}>{line}</p>)}
          <button type="button" data-testid="button-prologue-continue" onClick={() => setPhase("intro")} className="mt-4 min-h-11 w-full border border-[#ffb347] bg-black px-3 tracking-[0.25em]">WALK IN</button>
        </div>
      </main>
    );
  }
  if (phase === "intro") return <main data-testid="salaryman-sim-intro" className={wrap}><Scripted script={ONBOARDING_INTRO} done={() => setPhase("choose")} /></main>;
  if (phase === "work" && chosen) {
    const next = (e: Employment | null) => { sfx.click(); setJob(e); if (returning) finish(chosen, e); else setPhase("kit"); };
    return (
      <main data-testid="salaryman-sim-work" className={`${wrap} flex flex-col items-center justify-center px-5`} style={{ color: amber }}>
        <p className="text-[11px] tracking-[0.3em] text-[#00e5ff]">REGISTRATION · RECEPTION</p>
        <h1 className="mt-2 text-lg tracking-[0.2em]">WHO DO YOU WORK FOR?</h1>
        <div className="mt-5 w-full max-w-[340px] space-y-2">
          {employments.map((e) => (
            <button key={e.orgId} type="button" data-testid={`button-employment-${e.orgId}`} onClick={() => next(e)}
              className="block w-full border border-[#6b5433] bg-black px-4 py-3 text-left text-sm tracking-[0.12em]">
              <div>{e.orgName.toUpperCase()}</div>
              <div className="mt-1 text-xs opacity-80">{e.title.toUpperCase()}</div>
            </button>
          ))}
          <button type="button" data-testid="button-employment-none" onClick={() => next(null)}
            className="block w-full border border-[#6b5433] bg-black px-4 py-3 text-left text-sm tracking-[0.12em]">
            <div>NO ONE YET</div>
            <div className="mt-1 text-xs opacity-80">LOOKING FOR WORK</div>
          </button>
        </div>
      </main>
    );
  }
  if (phase === "kit" && chosen) {
    return <main data-testid="salaryman-sim-kit" className={wrap}><Scripted script={ONBOARDING_KIT} done={() => finish(chosen, job)} /></main>;
  }
  return (
    <main data-testid="salaryman-sim-character-select" onContextMenu={(e) => e.preventDefault()} className={`${wrap} flex flex-col`} style={{ color: amber }}>
      <div className="px-5 pt-[calc(env(safe-area-inset-top)+18px)] text-center">
        <p className="text-[11px] tracking-[0.3em] text-[#00e5ff]">REGISTRATION · RECEPTION</p>
        <h1 className="mt-2 text-lg tracking-[0.2em]">WHO WALKS IN?</h1>
      </div>
      <div className="relative min-h-0 flex-1">
        {(["boy", "girl"] as const).map((c) => (
          <div key={c} className="absolute inset-y-0 w-1/2 transition-opacity" style={{ left: c === "boy" ? 0 : "50%", opacity: pick === c ? 1 : 0.45 }}>
            <PersonPreview3D look={LOOKS[c]} walking={pick === c} className="absolute inset-0" />
            <button type="button" data-testid={`button-character-${c}`} aria-label={CARD[c].name} onClick={() => { sfx.click(); setPick(c); }} className="absolute inset-0" />
          </div>
        ))}
      </div>
      <div className="px-5 pb-[calc(env(safe-area-inset-bottom)+22px)] text-center">
        <div className="mx-auto mb-3 w-[min(320px,100%)] border border-[#6b5433] bg-black/80 px-4 py-2" data-testid="panel-character-card">
          <div className="text-sm tracking-[0.3em]">{CARD[pick].name}</div>
          <div className="mt-1 text-xs opacity-80">{CARD[pick].line}</div>
        </div>
        <button type="button" data-testid="button-character-confirm" onClick={() => { sfx.click(); setChosen(pick); if (employments.length > 0) { setPhase("work"); return; } if (returning) { finish(pick, null); return; } setPhase("kit"); }}
          className="w-[min(320px,100%)] border border-[#ffb347] bg-[#2a1f10] px-4 py-3 text-sm tracking-[0.25em]">REGISTER</button>
      </div>
    </main>
  );
}
