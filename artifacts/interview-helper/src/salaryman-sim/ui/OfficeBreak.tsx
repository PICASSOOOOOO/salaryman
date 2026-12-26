import { useEffect, useState } from "react";

const amber = "#ffb347";
const cyan = "#00e5ff";

function mmss(ms: number) {
  const t = Math.max(0, Math.ceil(ms / 1000));
  return `${String(Math.floor(t / 60)).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
}

/** Out of hearts inside your own office: no clinic, a forced break where you sit.
 *  You can't move, but the office, the terminal and the automation keep working for you. */
export function OfficeBreak({ until, total, onDone, onMonitor, onDesk, onComms }: {
  until: number; total: number; onDone: () => void;
  onMonitor: () => void; onDesk: () => void; onComms: () => void;
}) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 500); return () => window.clearInterval(t); }, []);
  const left = until - now;
  useEffect(() => { if (left <= 0) onDone(); }, [left, onDone]);
  const pct = Math.min(100, Math.max(0, (1 - left / total) * 100));
  const btn = "rounded border px-2 py-2 text-[11px] tracking-[0.15em]";
  return (
    <div data-testid="panel-office-break" className="absolute inset-x-2 bottom-3 z-40 mx-auto max-w-sm rounded-xl p-3 text-center font-mono" style={{ background: "#050505", border: `1px solid ${amber}`, color: amber }}>
      <p className="text-[11px] tracking-[0.3em]" style={{ color: cyan }}>OUT OF HEARTS · TAKE A BREAK</p>
      <p data-testid="text-office-break-timer" className="my-1 text-2xl tracking-[0.3em]">{mmss(left)}</p>
      <div className="mx-auto mb-2 h-1 w-full rounded" style={{ background: "#222" }}><div className="h-1 rounded" style={{ width: `${pct}%`, background: amber }} /></div>
      <p className="mb-2 text-[11px]">YOU STAY PUT. THE OFFICE KEEPS WORKING.</p>
      <div className="grid grid-cols-3 gap-2">
        <button data-testid="button-break-monitor" className={btn} style={{ background: "#000", borderColor: amber, color: amber }} onClick={onMonitor}>MONITOR</button>
        <button data-testid="button-break-desk" className={btn} style={{ background: "#000", borderColor: amber, color: amber }} onClick={onDesk}>FRONT DESK</button>
        <button data-testid="button-break-comms" className={btn} style={{ background: "#000", borderColor: amber, color: amber }} onClick={onComms}>STATIC</button>
      </div>
    </div>
  );
}

/** The phone is fixed to the office: a minute's note on where you are coming from. */
export function CommuteBanner({ until, from }: { until: number; from: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 500); return () => window.clearInterval(t); }, []);
  return (
    <div data-testid="banner-commute" className="pointer-events-none absolute inset-x-2 top-20 z-40 mx-auto max-w-xs rounded-lg px-3 py-2 text-center font-mono" style={{ background: "#050505", border: `1px solid ${cyan}`, color: amber }}>
      <p className="text-[10px] tracking-[0.25em]" style={{ color: cyan }}>ON YOUR WAY TO THE OFFICE{from ? ` · FROM ${from}` : ""}</p>
      <p data-testid="text-commute-timer" className="text-lg tracking-[0.3em]">{mmss(until - now)}</p>
    </div>
  );
}

/** Leaving the office from the phone (user, Dec 22): the front door is locked from the outside, so the way out is to
 *  call it a day: go to bed, use the restroom or go home. Each one saves and closes the widget. */
export function LeaveOffice({ bed, home, onBed, onRestroom, onStay, title }: {
  bed: string | null; home: boolean; onBed: () => void; onRestroom: () => void; onStay: () => void; title: string;
}) {
  const btn = "w-full rounded border px-2 py-2 text-left text-[11px] tracking-[0.15em]";
  const st = { background: "#000", borderColor: amber, color: amber };
  return (
    <div data-testid="panel-leave-office" className="absolute inset-x-2 bottom-3 z-40 mx-auto max-w-sm rounded-xl p-3 font-mono" style={{ background: "#050505", border: `1px solid ${amber}`, color: amber }}>
      <p className="text-center text-[11px] tracking-[0.3em]" style={{ color: cyan }}>{title}</p>
      <p className="mb-2 mt-1 text-center text-[11px]">CALL IT A DAY. IT SAVES AND CLOSES.</p>
      <div className="space-y-2">
        {bed && <button data-testid="button-leave-bed" className={btn} style={st} onClick={onBed}>{home ? "GO HOME" : "GO TO BED"} · {bed} · FULL HEARTS</button>}
        <button data-testid="button-leave-restroom" className={btn} style={st} onClick={onRestroom}>USE THE RESTROOM · +1 HEART</button>
        <button data-testid="button-leave-stay" className={btn} style={{ ...st, borderColor: "#5a4020", color: "#a8864f" }} onClick={onStay}>STAY AND WORK</button>
      </div>
    </div>
  );
}

/** The last screen before the widget closes. */
export function SignedOff({ line }: { line: string }) {
  return (
    <div data-testid="panel-signed-off" className="absolute inset-0 z-[60] flex flex-col items-center justify-center gap-2 bg-black font-mono" style={{ color: amber }}>
      <p className="text-[11px] tracking-[0.3em]" style={{ color: cyan }}>SAVED</p>
      <p className="text-sm tracking-[0.25em]">{line}</p>
    </div>
  );
}
