import { useState } from "react";
import { MEMO_FIAT, TASK_FIAT, type DeskTask } from "../data/secretary";
import { AsciiFrame } from "./AsciiFrame";

/** THE FRONT DESK's work: requests for the office's PABLO (PABLO PRIME) and memos a courier carries to other suites. */
export function SecretaryDesk({ who, prime, tasks, suites, onAdd, onClose }: {
  who: string; prime: boolean; tasks: DeskTask[]; suites: Array<{ slotId: string; name: string }>;
  onAdd: (kind: "task" | "memo", text: string, to?: string) => void; onClose: () => void;
}) {
  const amber = "#ffb347";
  const dark = { background: "#05060a", color: amber, border: "1px solid #6b5433" };
  const field = { background: "#000", color: "#ffe2b0", border: "1px solid #6b5433" };
  const [tab, setTab] = useState<"task" | "memo">(prime ? "task" : "memo");
  const [text, setText] = useState("");
  const [to, setTo] = useState(suites[0]?.slotId ?? "");
  const label: Record<DeskTask["status"], string> = { queued: "ON HER DESK", working: "WORKING ON IT", out: "WITH THE COURIER", done: "DONE", failed: "COULDN'T" };
  return (
    <div className="pointer-events-auto absolute inset-x-0 top-14 z-30 mx-auto w-[min(500px,calc(100vw-16px))]" data-testid="panel-secretary">
      <AsciiFrame title={`${who} · FRONT DESK`} onClose={onClose}>
        <div className="max-h-[min(70vh,calc(100dvh-290px))] space-y-1.5 overflow-y-auto font-mono text-[#ffb347]">
          <div className="flex gap-1">
            {(["task", "memo"] as const).map((t) => (
              <button key={t} type="button" className="flex-1 px-2 py-1.5 text-[11px] tracking-[0.12em]" style={{ ...dark, ...(tab === t ? { background: "#2a1d08", border: `1px solid ${amber}` } : {}) }} onClick={() => setTab(t)} data-testid={`tab-desk-${t}`}>
                {t === "task" ? "HANDLE SOMETHING" : "SEND A MEMO"}
              </button>
            ))}
          </div>
          {tab === "task" && !prime && <p className="text-[11px] text-[#e8cfa0]">"That's PABLO PRIME work. With the package I can run things for the office through PABLO. Until then I can type memos."</p>}
          {(tab === "memo" || prime) && (
            <>
              {tab === "memo" && (suites.length ? (
                <select value={to} onChange={(e) => setTo(e.target.value)} className="w-full p-2 text-[11px]" style={field} data-testid="select-memo-to">
                  {suites.map((s) => <option key={s.slotId} value={s.slotId}>{s.name} · SUITE {s.slotId}</option>)}
                </select>
              ) : <p className="text-[11px] text-[#a8864f]">NO OTHER BUSINESSES IN YOUR CITY HOLD A SUITE YET.</p>)}
              <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 500))} rows={3} placeholder={tab === "task" ? "WHAT SHOULD SHE HANDLE? (E.G. ADD A DEAL FOR ACME AT ƒ5,000)" : "THE MEMO"} className="w-full p-2 text-[11px]" style={field} data-testid="input-desk-text" />
              <button type="button" disabled={!text.trim() || (tab === "memo" && !to)} className="block w-full px-2 py-1.5 text-[11px] tracking-[0.12em]" style={{ ...dark, border: `1px solid ${amber}` }} data-testid="button-desk-add"
                onClick={() => { onAdd(tab, text.trim(), tab === "memo" ? to : undefined); setText(""); }}>
                {tab === "task" ? `PUT IT ON HER DESK · ƒ${TASK_FIAT} WHEN DONE` : `TYPE IT AND SEND THE COURIER · ƒ${MEMO_FIAT}`}
              </button>
            </>
          )}
          <div className="pt-1 text-[10px] tracking-[0.3em] text-[#a8864f]">HER DESK</div>
          {tasks.length ? [...tasks].reverse().map((t) => (
            <div key={t.id} className="px-2 py-1 text-[11px]" style={{ border: "1px solid #3a2e1c" }}>
              <div className="flex justify-between"><span>{t.kind === "memo" ? `MEMO → ${t.toName ?? t.to}` : "REQUEST"}</span><span className={t.status === "done" ? "text-[#7dff9a]" : t.status === "failed" ? "text-[#ff7a7a]" : "text-[#a8864f]"}>{label[t.status]}</span></div>
              <div className="text-[#e8cfa0]">{t.text}</div>
              {t.result && <div className="mt-0.5 text-[#cfe8ff]">{t.result}</div>}
            </div>
          )) : <p className="text-[11px] text-[#a8864f]">NOTHING ON HER DESK.</p>}
        </div>
      </AsciiFrame>
    </div>
  );
}
