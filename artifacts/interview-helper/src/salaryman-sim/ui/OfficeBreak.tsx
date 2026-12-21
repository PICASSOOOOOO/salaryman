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
        <button data-testid="button-break-comms" className={btn} style={{ background: "#000", borderColor: amber, color: amber }} onClick={onComms}>COMMS</button>
      </div>
    </div>
  );
}

/** The phone is fixed to the office: a minute's note on where you are coming from. */
export function CommuteBanner({ until, from }: { until: number; from: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 500); return () => window.clearInterval(t); }, []);
  return (
    <div data-testid="banner-commute" className="pointer-events-none absolute inset-x-2 top-14 z-40 mx-auto max-w-xs rounded-lg px-3 py-2 text-center font-mono" style={{ background: "#050505", border: `1px solid ${cyan}`, color: amber }}>
      <p className="text-[10px] tracking-[0.25em]" style={{ color: cyan }}>ON YOUR WAY TO THE OFFICE{from ? ` · FROM ${from}` : ""}</p>
      <p data-testid="text-commute-timer" className="text-lg tracking-[0.3em]">{mmss(until - now)}</p>
    </div>
  );
}
