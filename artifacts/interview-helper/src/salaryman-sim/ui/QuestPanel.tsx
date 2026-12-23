import { useEffect, useState } from "react";
import type { PartyInvite, PartyView } from "../data/party";
import { opensAt, questById, QUESTS, standingUses, timeLeft, windowLeft, type Quest, type QuestLog, type Run } from "../data/quests";
import { AsciiFrame } from "./AsciiFrame";

/** QUESTS and your PARTY (user, Dec 23): five long jobs, and the up to four people you take them on with. */
const f = (n: number) => `ƒ${n.toLocaleString("en-US")}`;
const st = (on = true, hot = false) => ({ background: hot ? "#2a1d08" : "#05060a", color: "#ffb347", border: `1px solid ${hot ? "#ffb347" : "#6b5433"}`, minHeight: 40, opacity: on ? 1 : 0.45 });
const head = "pt-3 pb-1 text-[10px] tracking-[0.3em] text-[#a8864f]";
const wait = (ms: number) => { const m = Math.max(1, Math.ceil(ms / 60000)); return m >= 60 ? `${Math.floor(m / 60)}H ${m % 60}M` : `${m} MIN`; };

export function QuestPanel({ log, run, party, nearby, locked, onStart, onQuit, onAsk, onAskName, onLeave, onClose }: {
  log: QuestLog; run: Run | null; party: PartyView | null; nearby: ReadonlyArray<{ id: string; name: string }>; /** the phone stays in the office */ locked?: boolean;
  onStart: (q: Quest) => void; onQuit: () => void; onAsk: (id: string) => void; onAskName: (name: string) => void; onLeave: () => void; onClose: () => void;
}) {
  const [name, setName] = useState(""), [open, setOpen] = useState<string | null>(run?.quest ?? null), now = Date.now();
  const inParty = new Set(party?.members.map((m) => m.id) ?? []), room = !party || party.members.length < 4, canStart = !party || party.lead;
  return (
    <div className="pointer-events-auto absolute inset-x-0 top-14 z-40 mx-auto w-[min(560px,calc(100vw-12px))]" data-testid="panel-quests">
      <AsciiFrame title="QUESTS" onClose={onClose}>
        <div className="max-h-[calc(100dvh-170px)] overflow-y-auto font-mono text-[12px] text-[#ffb347]">
          <div className="text-[10px] tracking-[0.3em] text-[#a8864f]">YOUR PARTY · EVERYONE IN IT IS PAID IN FULL</div>
          <div className="mt-1 grid grid-cols-2 gap-1.5 sm:grid-cols-4" data-testid="party-members">
            {(party?.members ?? [{ id: "me", name: "YOU", me: true, floor: null }]).map((m) => (
              <div key={m.id} className="px-2 py-2" style={{ background: "#0c0a08", border: "1px solid #ffb347" }}><div className="truncate text-[#ffe2b0]">{m.me ? "YOU" : m.name}{party && party.leader === m.name ? " ★" : ""}</div><div className="text-[10px] text-[#a8864f]">{m.me ? "HERE" : m.floor ? `FLOOR ${m.floor}` : "AWAY"}</div></div>
            ))}
            {(party?.asked ?? []).map((n) => <div key={n} className="px-2 py-2" style={{ border: "1px dashed #6b5433" }}><div className="truncate">{n}</div><div className="text-[10px] text-[#a8864f]">ASKED…</div></div>)}
          </div>
          {room && (
            <div className="mt-1.5 space-y-1.5">
              {nearby.filter((p) => !inParty.has(p.id)).slice(0, 6).map((p) => <button key={p.id} type="button" className="mr-1.5 px-3" style={st()} data-testid={`party-ask-${p.id}`} onClick={() => onAsk(p.id)}>+ {p.name}</button>)}
              <form className="flex gap-1.5" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { onAskName(name.trim()); setName(""); } }}>
                <input value={name} onChange={(e) => setName(e.target.value)} maxLength={20} placeholder="USERNAME" aria-label="Username to invite" className="min-w-0 flex-1 px-2 uppercase text-[#ffe2b0]" style={{ background: "#0b0906", border: "1px solid #6b5433", minHeight: 40, fontSize: 16 }} data-testid="party-name" />
                <button type="submit" className="px-3" style={st(!!name.trim())} data-testid="party-ask-name">ASK TO JOIN</button>
              </form>
            </div>
          )}
          {party && <button type="button" className="mt-1.5 px-3" style={st()} data-testid="party-leave" onClick={onLeave}>LEAVE THE PARTY</button>}

          <div className={head}>THE JOBS · ALL OF THEM ARE HARD</div>
          <div className="space-y-1.5">
            {QUESTS.map((q) => {
              const on = run?.quest === q.id && run.state === "on", shut = opensAt(log, q.id, now), show = open === q.id;
              return (
                <div key={q.id} style={{ border: `1px solid ${on ? "#5dff7a" : show ? "#ffb347" : "#6b5433"}`, background: "#07070b" }}>
                  <button type="button" className="flex w-full items-center gap-2 px-3 py-2 text-left" style={{ minHeight: 48 }} data-testid={`quest-${q.id}`} onClick={() => setOpen(show ? null : q.id)}>
                    <span className="min-w-0 flex-1"><span className="block text-[14px] tracking-[0.12em] text-[#ffe2b0]">{q.name}</span><span className="block text-[10px] text-[#a8864f]">{q.giver}{q.crime ? " · A CRIME" : ""}{log.done[q.id] ? " · DONE BEFORE" : ""}</span></span>
                    <span className="text-right text-[16px]" style={{ color: "#ffd84a" }}>{f(q.pay)}<span className="block text-[10px] text-[#a8864f]">EACH</span></span>
                  </button>
                  {show && (
                    <div className="space-y-2 px-3 pb-3">
                      <p className="normal-case leading-5 text-[#e8cfa0]">{q.pitch}</p>
                      <ol className="space-y-1 text-[11px]">{q.stages.map((s, i) => <li key={i} className="flex gap-2" style={{ color: on && run!.stage > i ? "#5dff7a" : on && run!.stage === i ? "#ffe2b0" : "#a8864f" }}><span>{on && run!.stage > i ? "✓" : i + 1}</span><span>{s.text}</span></li>)}</ol>
                      {on ? <button type="button" className="w-full" style={st()} data-testid="quest-quit" onClick={onQuit}>GIVE IT UP</button>
                        : <button type="button" className="w-full" disabled={!!run || !!shut || !canStart || locked} style={st(!run && !shut && canStart && !locked, true)} data-testid={`quest-start-${q.id}`} onClick={() => onStart(q)}>
                          {locked ? "TAKE QUESTS ON THE DESKTOP" : run ? "FINISH THE ONE YOU'RE ON" : shut ? `OPENS IN ${wait(shut - now)}` : !canStart ? `${party?.leader} STARTS IT` : party && party.members.length > 1 ? `START · ALL ${party.members.length} OF YOU` : "START ALONE"}
                        </button>}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </AsciiFrame>
    </div>
  );
}

/** The step you're on, its clock, and who is with you. */
export function QuestTracker({ run, party, clock, compact }: { run: Run; party: PartyView | null; clock: () => number; compact?: boolean }) {
  const [, tick] = useState(0);
  useEffect(() => { const t = window.setInterval(() => tick((n) => n + 1), 250); return () => window.clearInterval(t); }, []);
  const q = questById(run.quest), s = q?.stages[run.stage]; if (!q || !s) return null;
  const now = clock(), left = timeLeft(s, run, now), win = windowLeft(s, run, now), done = standingUses(s, run), red = left < 30;
  const others = party?.members.filter((m) => !m.me && run.names?.includes(m.name)) ?? [];
  return (
    <div data-testid="quest-tracker" className="pointer-events-none font-mono" style={{ width: compact ? 210 : 280, background: "linear-gradient(180deg,#0c0a14f2,#07060cf2)", border: "1px solid #ffb347", boxShadow: "0 0 0 1px #000, 0 6px 18px #000a", padding: "8px 10px", color: "#ffb347" }}>
      <div className="flex items-baseline justify-between"><span style={{ fontSize: 11, letterSpacing: "0.2em" }}>{q.name}</span><span data-testid="quest-clock" style={{ fontSize: 20, color: red ? "#ff6a4a" : "#ffe2b0" }}>{Math.floor(left / 60)}:{String(Math.floor(left % 60)).padStart(2, "0")}</span></div>
      <div className="mt-1 flex gap-1">{q.stages.map((_, i) => <span key={i} style={{ flex: 1, height: 4, background: i < run.stage ? "#5dff7a" : i === run.stage ? "#ffb347" : "#3a2c18" }} />)}</div>
      <div data-testid="quest-step" style={{ marginTop: 7, fontSize: 12, lineHeight: 1.45, color: "#fff0d4" }}>{s.text}</div>
      {s.kind === "many" && <div className="mt-1.5 space-y-0.5" style={{ fontSize: 11 }}>{s.at.map((p, i) => { const ok = done.includes(String(i)); return <div key={i} style={{ color: ok ? "#5dff7a" : "#a8864f" }}>{ok ? "■" : "□"} {p.name}</div>; })}{win !== null && <div style={{ color: win < 6 ? "#ff6a4a" : "#7ae2ff" }}>{Math.max(0, win).toFixed(0)} SECONDS TO THE REST</div>}</div>}
      {s.kind === "hold" && <div className="mt-2" style={{ height: 8, background: "#2a1d08" }}><div style={{ height: "100%", width: `${Math.min(100, (run.held / (s.secs ?? 1)) * 100)}%`, background: "#5dff7a", transition: "width .5s linear" }} /></div>}
      {others.length > 0 && <div style={{ marginTop: 7, fontSize: 10, color: "#9ff0b4" }}>{others.map((m) => `✦ ${m.name} ${m.floor ? `· ${m.floor}` : "· AWAY"}`).join("   ")}</div>}
    </div>
  );
}

/** Someone wants you with them. */
export function PartyAsk({ ask, onAnswer }: { ask: PartyInvite; onAnswer: (ok: boolean) => void }) {
  return (
    <div data-testid="party-invite" className="absolute left-1/2 z-30 w-[min(340px,calc(100vw-24px))] -translate-x-1/2 p-3 font-mono text-[12px] text-[#ffb347]" style={{ top: 150, background: "#000", border: "1px solid #ffb347" }}>
      <div className="tracking-[0.2em]">{ask.from} WANTS YOU IN THEIR PARTY</div><div className="mt-1 text-[#e8d6b0]">QUESTS TOGETHER · EVERYONE IS PAID</div>
      <div className="mt-2 grid grid-cols-2 gap-2"><button type="button" style={st(true, true)} data-testid="party-yes" onClick={() => onAnswer(true)}>JOIN</button><button type="button" style={st()} data-testid="party-no" onClick={() => onAnswer(false)}>NOT NOW</button></div>
    </div>
  );
}

/** Payday, or not. */
export function QuestResult({ quest, won, why, names, onClose }: { quest: Quest; won: boolean; why?: string; names: string[]; onClose: () => void }) {
  useEffect(() => { const t = window.setTimeout(onClose, 9000); return () => window.clearTimeout(t); }, [onClose]);
  const c = won ? "#ffd84a" : "#ff7a5e";
  return (
    <button type="button" data-testid="quest-result" onClick={onClose} className="absolute inset-0 z-50 grid place-items-center font-mono" style={{ background: "radial-gradient(ellipse at 50% 50%, #0c0a14e8 0 30%, #05050acc 60%, #05050a66 100%)", color: c, width: "100%", cursor: "pointer" }}>
      <style>{`@keyframes q-up{0%{opacity:0;transform:translateY(26px) scale(.94)}100%{opacity:1;transform:none}}@keyframes q-line{from{transform:scaleX(0)}to{transform:none}}`}</style>
      <div style={{ textAlign: "center", animation: "q-up .55s cubic-bezier(.2,.8,.2,1) both" }}>
        <div style={{ fontSize: 13, letterSpacing: "0.4em", color: "#c9a062" }}>{quest.name}</div>
        <div style={{ height: 2, margin: "14px auto", width: "min(440px,80vw)", background: c, animation: "q-line .6s .15s ease-out both" }} />
        <div style={{ fontSize: "clamp(38px,9vw,76px)", fontWeight: 700, lineHeight: 1.1, textShadow: `0 0 30px ${c}66` }}>{won ? f(quest.pay) : "FAILED"}</div>
        <div style={{ marginTop: 12, fontSize: 13, letterSpacing: "0.18em", color: "#ffe2b0" }}>{won ? (names.length > 1 ? `EACH · ${names.join(" · ")}` : "ALL YOURS") : why}</div>
      </div>
    </button>
  );
}
