import { useEffect, useState } from "react";
import { DialogueScene, PortraitArt } from "./DialogueScene";
import { ONBOARDING_INTRO, ONBOARDING_KIT, ONBOARDING_PROLOGUE, hasSeenIntro, markIntroSeen, shouldPlayIntro } from "../data/onboarding";
import type { Dialogue } from "../data/dialogues";
import { PLAYER_START_STATS } from "../data/stats";
import { sfx } from "../audio/sfx";
import { TowerPicture, WALK_IN } from "./TitleScreen";
import type { Employment } from "../data/employment";
import { BODIES, DEFAULT_ORIGIN, FACTIONS, startStats, type Body, type Faction, type Origin } from "../data/origins";
import { STAT_LABEL, type StatKey } from "../data/stats";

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
  const typed = useTyped(Array.isArray(n.text) ? n.text[0] ?? "" : n.text);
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

/** Dark buttons only: set inline so no site style can turn them light. */
function Pick({ on, children, onClick, testId }: { on: boolean; children: React.ReactNode; onClick: () => void; testId: string }) {
  return (
    <button type="button" data-testid={testId} onClick={() => { sfx.click(); onClick(); }}
      style={{ flex: 1, minHeight: 44, padding: "6px 4px", background: on ? "#2a1f10" : "#000", color: on ? "#ffb347" : "#a8864f", border: `1px solid ${on ? "#ffb347" : "#3a2f1c"}`, fontSize: 12, letterSpacing: "0.12em" }}>
      {children}
    </button>
  );
}

const fmt = (m: Partial<Record<StatKey, number>>, sign: string) => Object.entries(m).map(([k, v]) => `${STAT_LABEL[k as StatKey]} ${sign}${v}`).join(" · ");

/** First thing a player sees: pick who walks into the tower. Same 3D ASCII look as the game. */
export function Onboarding({ onChoose, employments = [] }: { onChoose: (o: Origin, e: Employment | null) => void; employments?: Employment[] }) {
  const [returning] = useState(() => hasSeenIntro());
  const [phase, setPhase] = useState<Phase>(() => (shouldPlayIntro() ? "prologue" : "choose"));
  const [walking, setWalking] = useState(false);
  const [body, setBody] = useState<Body>(DEFAULT_ORIGIN.body);
  const [faction, setFaction] = useState<Faction>(DEFAULT_ORIGIN.faction);
  const [chosen, setChosen] = useState<Origin | null>(null);
  const [job, setJob] = useState<Employment | null>(null);
  const finish = (o: Origin, e: Employment | null) => { markIntroSeen(); onChoose(o, e); };

  const wrap = "salaryman-sim select-none [-webkit-touch-callout:none] [-webkit-user-select:none] [-webkit-tap-highlight-color:transparent] fixed inset-0 z-[70] overflow-hidden bg-black font-mono";

  if (phase === "prologue") {
    // the welcome is given on the street, over the opening picture; WALK IN opens the doors
    return (
      <main data-testid="salaryman-sim-intro" className={wrap}>
        <TowerPicture leaving={walking} />
        <div data-testid="panel-prologue" style={{ position: "absolute", left: "50%", bottom: "calc(env(safe-area-inset-bottom) + 14px)", transform: "translateX(-50%)", width: "min(calc(100% - 28px), 420px)", padding: "12px 14px", textAlign: "center", fontSize: 13, lineHeight: 1.45, color: "#ffcf7a", background: "rgba(10,6,16,.9)", border: "1px solid #6b5433", opacity: walking ? 0 : 1, transition: "opacity 200ms" }}>
          {ONBOARDING_PROLOGUE.map((line, i) => <p key={line} style={{ margin: "0 0 5px", ...(i === 0 ? { fontSize: 16, letterSpacing: "0.12em" } : {}) }}>{line}</p>)}
          <button type="button" data-testid="button-prologue-continue" disabled={walking} onClick={() => { sfx.door(); setWalking(true); window.setTimeout(() => setPhase("intro"), WALK_IN); }} style={{ marginTop: 5, minHeight: 44, width: "100%", border: "1px solid #ffb347", background: "#000", color: "#ffb347", letterSpacing: "0.25em" }}>WALK IN</button>
        </div>
      </main>
    );
  }
  if (phase === "intro") return <main data-testid="salaryman-sim-intro" className={wrap}><Scripted script={ONBOARDING_INTRO} done={() => setPhase("choose")} /></main>;
  if (phase === "work" && chosen) {
    const next = (e: Employment | null) => { sfx.click(); setJob(e); if (returning) finish(chosen, e); else setPhase("kit"); };
    return (
      <main data-testid="salaryman-sim-work" className={`${wrap} flex flex-col items-center justify-center px-5`} style={{ color: amber }}>
        <h1 className="text-lg tracking-[0.2em]">WHO ARE YOU WITH?</h1>
        <div className="mt-5 w-full max-w-[340px] space-y-2">
          {employments.map((e) => (
            <button key={e.orgId} type="button" data-testid={`button-employment-${e.orgId}`} onClick={() => next(e)}
              style={{ background: "#000", color: "#ffb347" }} className="block w-full border border-[#6b5433] px-4 py-3 text-left text-sm tracking-[0.12em]">
              <div>{e.orgName.toUpperCase()}</div>
              <div className="mt-1 text-xs opacity-80">{e.title.toUpperCase()}</div>
            </button>
          ))}
          <button type="button" data-testid="button-employment-none" onClick={() => next(null)}
            style={{ background: "#000", color: "#ffb347" }} className="block w-full border border-[#6b5433] px-4 py-3 text-left text-sm tracking-[0.12em]">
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
  const f = FACTIONS[faction];
  const b = BODIES[body];
  const stats = startStats({ body, faction });
  void stats;
  const bodyPlus = fmt(b.plus, "+");
  // the portrait fills the space above the cards: 44 cells wide, 36 rows at 0.6em
  const portraitFs = Math.max(7, Math.min(16, Math.floor(Math.min(window.innerWidth * 0.9 / (44 * 0.6), (window.innerHeight - 330) / (36 * 0.6)))));
  return (
    <main data-testid="salaryman-sim-character-select" onContextMenu={(e) => e.preventDefault()} className={`${wrap} flex flex-col`} style={{ color: amber, colorScheme: "dark" }}>
      <h1 className="px-5 pt-[calc(env(safe-area-inset-top)+18px)] text-center text-lg tracking-[0.2em]">WHO ARE YOU?</h1>
      <div className="relative min-h-0 flex-1" data-testid="preview-character">
        {/* the same living ASCII portrait as everyone in the tower: blinks, glances, hair moves; the faction sets the mood */}
        <div className="absolute inset-0 flex items-end justify-center overflow-hidden" style={{ WebkitMaskImage: "linear-gradient(to bottom, #000 75%, transparent 100%)", maskImage: "linear-gradient(to bottom, #000 75%, transparent 100%)" }}>
          <PortraitArt portrait={`Player-${body}`} mood={body === "replicant" ? "professional" : faction === "suit" ? "professional" : faction === "outlander" ? "mad" : "happy"} typedText="" fs={portraitFs} look={0} quiet />
        </div>
      </div>
      <div className="mx-auto w-[min(380px,100%)] px-4 pb-[calc(env(safe-area-inset-bottom)+18px)]">
        <div style={{ display: "flex", gap: 6 }}>
          {(Object.keys(BODIES) as Body[]).map((k) => <Pick key={k} on={body === k} testId={`button-body-${k}`} onClick={() => setBody(k)}>{BODIES[k].name}</Pick>)}
        </div>
        <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
          {(Object.keys(FACTIONS) as Faction[]).map((k) => <Pick key={k} on={faction === k} testId={`button-faction-${k}`} onClick={() => setFaction(k)}>{FACTIONS[k].name}</Pick>)}
        </div>
        <div data-testid="panel-character-card" style={{ background: "#000", padding: "10px 2px", fontSize: 12, lineHeight: 1.5 }}>
          <div style={{ opacity: 0.9 }}>{f.backstory}</div>
          <div style={{ color: "#9be38d" }}>+ {fmt(f.plus, "+")}{bodyPlus ? ` · ${bodyPlus}` : ""}</div>
          <div style={{ color: "#ff6b5a" }}>− {fmt(f.minus, "−")}</div>
          <div style={{ opacity: 0.8 }}>{f.advantage} · {f.disadvantage}</div>
          {b.note && <div style={{ color: "#7aa7ff" }}>{b.note}</div>}
        </div>
        <button type="button" data-testid="button-character-confirm"
          onClick={() => { sfx.click(); const o = { body, faction }; setChosen(o); if (employments.length > 0) { setPhase("work"); return; } if (returning) { finish(o, null); return; } setPhase("kit"); }}
          style={{ width: "100%", minHeight: 48, background: "#2a1f10", color: "#ffb347", border: "1px solid #ffb347", letterSpacing: "0.25em", fontSize: 14 }}>CONTINUE</button>
      </div>
    </main>
  );
}
