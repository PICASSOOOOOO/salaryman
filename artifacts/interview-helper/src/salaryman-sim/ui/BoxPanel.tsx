import { useState } from "react";
import { BOX_CAP, BOX_ITEMS, type DepositBox } from "../data/vault";
import { AsciiFrame } from "./AsciiFrame";
/** Your safe deposit box, open on the viewing table in Banco Ombra's vault. */
export function BoxPanel({ box, cash, carrying, onCash, onItem, onClose }: { box: DepositBox; cash: number; carrying: readonly string[]; onCash: (into: boolean, n: number) => void; onItem: (into: boolean, name: string) => void; onClose: () => void }) {
  const [typed, setTyped] = useState("");
  const n = Math.max(0, Math.floor(Number(typed) || 0));
  const st = (on = true) => ({ background: "#05060a", color: "#ffb347", border: "1px solid #6b5433", minHeight: 40, opacity: on ? 1 : 0.4 });
  const count = (list: readonly string[]) => [...list.reduce((m, i) => m.set(i, (m.get(i) ?? 0) + 1), new Map<string, number>())];
  const b = (id: string, label: string, on: boolean, act: () => void) => <button key={id} type="button" data-testid={`box-${id}`} disabled={!on} className="px-2 text-left" style={st(on)} onClick={act}>{label}</button>;
  const head = "pt-2 pb-1 text-[10px] tracking-[0.3em] text-[#a8864f]";
  return (
    <div className="pointer-events-auto absolute inset-x-0 top-14 z-40 mx-auto w-[min(420px,calc(100vw-12px))]" data-testid="panel-box">
      <AsciiFrame title="SAFE DEPOSIT BOX" onClose={onClose}>
        <div className="max-h-[calc(100dvh-170px)] overflow-y-auto font-mono text-[12px] text-[#ffb347]">
          <div className="text-[26px] text-[#ffe0a0]" data-testid="box-fiat">ƒ{Math.floor(box.fiat).toLocaleString()}</div>
          <div className="text-[11px] text-[#a8864f]">YOU CARRY ƒ{Math.floor(cash).toLocaleString()} · HOLDS UP TO ƒ{BOX_CAP.toLocaleString()}</div>
          <input data-testid="box-amount" inputMode="numeric" value={typed} onChange={(e) => setTyped(e.target.value.replace(/\D/g, "").slice(0, 7))} placeholder="AMOUNT" className="mt-2 w-full px-3 py-2 text-[16px] text-[#ffe0a0]" style={{ background: "#0b0906", border: "1px solid #6b5433" }} />
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            {b("in", "PUT IN", n > 0 && cash >= 1, () => { onCash(true, n); setTyped(""); })}{b("out", "TAKE OUT", n > 0 && box.fiat >= 1, () => { onCash(false, n); setTyped(""); })}
            {b("in-all", "PUT IN ALL", cash >= 1, () => onCash(true, Infinity))}{b("out-all", "TAKE OUT ALL", box.fiat >= 1, () => onCash(false, Infinity))}
          </div>
          <div className={head}>IN THE BOX · {box.items.length}/{BOX_ITEMS}</div>
          <div className="grid grid-cols-2 gap-1.5">{count(box.items).map(([i, k]) => b(`take-${i}`, `${i}${k > 1 ? ` ×${k}` : ""} · TAKE`, true, () => onItem(false, i)))}</div>
          {carrying.length > 0 && <><div className={head}>ON YOU</div><div className="grid grid-cols-2 gap-1.5">{count(carrying).map(([i, k]) => b(`store-${i}`, `${i}${k > 1 ? ` ×${k}` : ""} · PUT IN`, box.items.length < BOX_ITEMS, () => onItem(true, i)))}</div></>}
          <div className="pt-3 text-[11px] leading-4 text-[#a8864f]">NOBODY CAN TOUCH THIS BUT YOU: NOT A CREW, NOT A COLLECTOR, NOT THE BANK.</div>
        </div>
      </AsciiFrame>
    </div>
  );
}
