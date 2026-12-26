import { useState, type CSSProperties } from "react";
import { agentLevel, HUSTLE_BUSINESSES, HUSTLE_MODELS, modelById, towerAgents, type HustleAgent } from "../data/hustle";
import { brandOf } from "../data/brands";
import { atCost } from "../data/pablo-corp";
import { leftWords, possessive, REGISTER_PRICE, WORTH_COPYING } from "../data/ip";

/** HUSTLE on a terminal: your agents, hiring one, and the tower's own. Inline styles, so page themes never repaint it. */
const btn: CSSProperties = { background: "#0b0d10", color: "#ffb347", border: "1px solid #ffb34788", borderRadius: 4, padding: "8px 10px", minHeight: 40, fontFamily: "inherit", fontSize: 12, cursor: "pointer" };
const on: CSSProperties = { ...btn, background: "#ffb347", color: "#0b0d10" };
const card: CSSProperties = { border: "1px solid #ffb34744", borderRadius: 6, padding: 10, marginTop: 8 };
const f = (n: number) => `${n < 0 ? "-" : ""}ƒ${Math.abs(Math.round(n)).toLocaleString()}`;

export function HustlePanel({ agents, slots, orgs, prime, priceIndex, busy, onHire, onPause, onLetGo, onTask, onRegister, onSue, onCopy, onClose }: {
  agents: HustleAgent[]; slots: number; orgs: string[]; prime: boolean; priceIndex: number; busy: string | null;
  onHire: (model: string, business: string, real: boolean) => boolean;
  onPause: (id: string) => void; onLetGo: (id: string) => void; onTask: (id: string, task: string) => void; onRegister: (id: string) => void; onSue: (id: string) => void; onCopy: (shop: string) => void; onClose: () => void;
}) {
  const [tab, setTab] = useState<"mine" | "hire" | "tower">(agents.length ? "mine" : "hire");
  const [model, setModel] = useState(HUSTLE_MODELS[0].id);
  const [biz, setBiz] = useState(orgs[0] ?? HUSTLE_BUSINESSES[0]);
  const [open, setOpen] = useState<string | null>(null);
  const [task, setTask] = useState("");
  const [sure, setSure] = useState<string | null>(null);
  const total = agents.reduce((a, x) => a + x.earned, 0);
  return (
    <div data-ui-panel="" data-ui-modal="" data-testid="hustle-panel" style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)", zIndex: 60, width: "min(560px, 94vw)", maxHeight: "min(86%, calc(100dvh - 90px))", overflowY: "auto", background: "#07080a", color: "#ffd9a0", border: "1px solid #ffb347", borderRadius: 8, padding: 14, fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <b style={{ flex: 1, color: "#ffb347", fontSize: 14 }}>HUSTLE</b>
        <span data-testid="hustle-slots">{`${Math.min(agents.length, slots)}/${slots} SANDBOXES · ${f(total)} MADE`}</span>
        <button type="button" style={btn} onClick={onClose} data-testid="hustle-close">✕</button>
      </div>
      <div style={{ display: "flex", gap: 6, marginTop: 10, flexWrap: "wrap" }}>
        {([["mine", `YOUR AGENTS (${agents.length})`], ["hire", "START ONE"], ["tower", "THE TOWER'S"]] as const).map(([k, l]) => <button key={k} type="button" style={tab === k ? on : btn} onClick={() => setTab(k)} data-testid={`hustle-tab-${k}`}>{l}</button>)}
      </div>
      {tab === "mine" && (agents.length ? agents.map((a, i) => (
        <div key={a.id} style={card} data-testid="hustle-agent">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <b style={{ flex: 1, color: a.real ? "#5ff2ff" : "#ffd9a0" }}>{a.business}</b>
            <span>{`${modelById(a.model).name} · LV ${agentLevel(a.hours)}`}</span>
          </div>
          <div style={{ opacity: 0.8, marginTop: 4 }}>{`${a.paused ? "PAUSED" : i >= slots ? "NO SANDBOX ON THIS TERMINAL" : "RUNNING"} · ${f(a.earned)} MADE · ${a.hours}H`}</div>
          {a.copied && (
            <div data-testid="hustle-copied" style={{ marginTop: 8, padding: 8, border: "1px solid #ff6a4a88", borderRadius: 4, color: "#ff9a7a" }}>
              {`${brandOf(a.copied.shop).name} IS SELLING A COPY · −35% · ${leftWords(a.copied.until, Date.now())}`}
              <button type="button" style={{ ...btn, width: "100%", marginTop: 6 }} onClick={() => onSue(a.id)} data-testid="hustle-sue">SUE AT SHADOW COURT</button>
            </div>
          )}
          {a.copying && <div style={{ marginTop: 6, color: "#9dff57" }}>{`SELLING ${possessive(brandOf(a.copying.shop).name)} IDEA · +30% · ${leftWords(a.copying.until, Date.now())}`}</div>}
          {a.report && <div style={{ marginTop: 6, color: a.report.ok ? "#9dff57" : "#ff8a6a", whiteSpace: "pre-wrap" }}>{`${a.report.task}\n${a.report.text}`}</div>}
          <div style={{ display: "flex", gap: 6, marginTop: 8, flexWrap: "wrap" }}>
            <button type="button" style={btn} onClick={() => onPause(a.id)}>{a.paused ? "RUN" : "PAUSE"}</button>
            <button type="button" style={btn} disabled={busy !== null} onClick={() => { setOpen(open === a.id ? null : a.id); setTask(""); }} data-testid="hustle-task-open">{busy === a.id ? "WORKING..." : "REAL TASK"}</button>
            {a.registered ? <span style={{ alignSelf: "center", color: "#9dff57" }}>REGISTERED</span> : agentLevel(a.hours) >= WORTH_COPYING && <button type="button" style={btn} onClick={() => onRegister(a.id)} data-testid="hustle-register">{`REGISTER · ${f(atCost(REGISTER_PRICE))}`}</button>}
            <button type="button" style={btn} onClick={() => { if (sure === a.id) { onLetGo(a.id); setSure(null); } else setSure(a.id); }}>{sure === a.id ? "TAP AGAIN TO SHUT IT DOWN" : "SHUT DOWN"}</button>
          </div>
          {open === a.id && (prime ? (
            <div style={{ marginTop: 8 }}>
              <textarea value={task} onChange={(e) => setTask(e.target.value)} maxLength={400} rows={3} placeholder="What should it do? It drafts and reports back; it never sends or spends." data-testid="hustle-task" style={{ width: "100%", boxSizing: "border-box", background: "#0b0d10", color: "#ffd9a0", border: "1px solid #ffb34788", borderRadius: 4, padding: 8, fontFamily: "inherit", fontSize: 13 }} />
              <button type="button" style={{ ...on, marginTop: 6 }} disabled={!task.trim() || busy !== null} onClick={() => { onTask(a.id, task.trim()); setOpen(null); }} data-testid="hustle-task-go">PUT IT TO WORK</button>
            </div>
          ) : <div style={{ marginTop: 8 }}>REAL TASKS COME WITH PABLO PRIME.</div>)}
        </div>
      )) : <div style={card}>NOBODY WORKING FOR YOU YET.</div>)}
      {tab === "hire" && (<>
        <div style={{ marginTop: 10 }}>MODEL</div>
        {HUSTLE_MODELS.map((m) => (
          <button key={m.id} type="button" onClick={() => setModel(m.id)} data-testid={`hustle-model-${m.id}`} style={{ ...(model === m.id ? on : btn), display: "block", width: "100%", textAlign: "left", marginTop: 6 }}>
            {`${m.name} · ${f(atCost(m.hire))} · ABOUT ${f((m.earn - m.upkeep) * priceIndex)} AN HOUR`}<br /><span style={{ opacity: 0.8 }}>{m.note}</span>
          </button>
        ))}
        <div style={{ marginTop: 10 }}>BUSINESS</div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
          {[...orgs, ...HUSTLE_BUSINESSES].map((b, i) => <button key={`${b}-${i}`} type="button" style={{ ...(biz === b ? on : btn), ...(i < orgs.length && biz !== b ? { color: "#5ff2ff", borderColor: "#5ff2ff88" } : {}) }} onClick={() => setBiz(b)}>{b.toUpperCase()}</button>)}
        </div>
        <button type="button" disabled={agents.length >= slots} style={{ ...on, width: "100%", marginTop: 12, opacity: agents.length >= slots ? 0.5 : 1 }} data-testid="hustle-hire" onClick={() => { if (onHire(model, biz, orgs.includes(biz))) setTab("mine"); }}>
          {agents.length >= slots ? "SANDBOXES FULL · A BETTER TERMINAL RUNS MORE" : `START IT · ${f(atCost(modelById(model).hire))}`}
        </button>
      </>)}
      {tab === "tower" && <div style={{ marginTop: 10, opacity: 0.8 }}>COPY ONE FOR +30% OVER TWO DAYS. THEY MAY SUE.</div>}
      {tab === "tower" && towerAgents(Date.now(), priceIndex).map((s) => { const mine = agents.some((a) => a.copying?.shop === s.shop); return (
        <div key={s.shop} style={{ display: "flex", gap: 8, alignItems: "center", padding: "6px 0", borderBottom: "1px solid #ffb34722" }}>
          <span style={{ flex: 1, minWidth: 0 }}>{brandOf(s.shop).name}<br /><span style={{ opacity: 0.7 }}>{`${s.model.name} LV ${s.level} · `}<span style={{ color: s.hour < 0 ? "#ff8a6a" : "#9dff57" }}>{`${f(s.hour)}/H`}</span></span></span>
          <button type="button" style={mine ? on : btn} disabled={mine} data-testid="hustle-copy" onClick={() => { if (sure === s.shop) { onCopy(s.shop); setSure(null); } else setSure(s.shop); }}>{mine ? "COPIED" : sure === s.shop ? "SURE?" : "COPY IT"}</button>
        </div>
      ); })}
    </div>
  );
}
