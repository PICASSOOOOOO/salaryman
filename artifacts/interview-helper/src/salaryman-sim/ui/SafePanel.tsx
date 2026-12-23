import { useState } from "react";
import { SAFE_CAP } from "../data/safe";
/** The office safe: what's in it, and moving cash in or out. */
export function SafePanel(props: { slotId: string; held: number; cash: number; onStore: (n: number) => void; onTake: (n: number) => void; onClose: () => void }) {
  const [typed, setTyped] = useState("");
  const dark = { background: "#0b0906", border: "1px solid #6b4f24" } as const;
  const n = Math.max(0, Math.floor(Number(typed) || 0));
  const amounts = [500, 5000];
  const btn = (key: string, label: string, on: boolean, act: () => void) => (
    <button key={key} type="button" data-testid={`safe-${key}`} disabled={!on} onClick={act} className="min-h-[40px] rounded px-2 py-2 text-left text-[12px] tracking-[0.1em]" style={{ ...dark, opacity: on ? 1 : 0.4 }}>{label}</button>
  );
  return (
    <div data-testid="panel-safe" className="absolute left-1/2 top-16 z-40 w-[min(340px,calc(100%-16px))] overflow-y-auto rounded-xl p-4 font-mono text-[#ffb347]" style={{ background: "#050403", border: "1px solid #c8953a", transform: "translateX(-50%)", maxHeight: "calc(100% - 80px)" }}>
      <div className="flex items-center justify-between text-[12px] tracking-[0.25em]"><span>SAFE · SUITE {props.slotId}</span><button type="button" aria-label="Close" data-testid="safe-close" onClick={props.onClose} className="px-3 py-2">✕</button></div>
      <div className="mt-2 text-[26px] text-[#ffe0a0]">ƒ{Math.floor(props.held).toLocaleString()}</div>
      <div className="text-[11px] text-[#9a8258]">YOU CARRY ƒ{Math.floor(props.cash).toLocaleString()} · HOLDS UP TO ƒ{SAFE_CAP.toLocaleString()}</div>
      <input data-testid="safe-amount" inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, "").slice(0, 7))} placeholder="AMOUNT" className="mt-3 w-full rounded px-3 py-2 text-[16px] text-[#ffe0a0]" style={dark} />
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        {btn("store", `PUT IN${n ? ` ƒ${n.toLocaleString()}` : ""}`, n > 0 && props.cash >= 1, () => { props.onStore(n); setTyped(""); })}
        {btn("take", `TAKE OUT${n ? ` ƒ${n.toLocaleString()}` : ""}`, n > 0 && props.held >= 1, () => { props.onTake(n); setTyped(""); })}
        {amounts.flatMap((a) => [btn(`store-${a}`, `PUT IN ƒ${a.toLocaleString()}`, props.cash >= a, () => props.onStore(a)), btn(`take-${a}`, `TAKE OUT ƒ${a.toLocaleString()}`, props.held >= a, () => props.onTake(a))])}
        {btn("store-all", "PUT IN ALL", props.cash >= 1, () => props.onStore(Infinity))}
        {btn("take-all", "TAKE OUT ALL", props.held >= 1, () => props.onTake(Infinity))}
      </div>
      <div className="mt-3 text-[11px] leading-4 text-[#9a8258]">NOBODY CAN LIFT IT OFF YOU HERE. A CREW COULD STILL COME FOR IT: KEEP A GUARD ON THE DOOR.</div>
    </div>
  );
}
