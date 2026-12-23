import { useRef, useState } from "react";
import { ARRANGE_MAX, cantStand, footprint, nextId, pieceAt, restFace, sealedOff, turned, type Arrangement } from "../data/arrange";
import { catalogItem, suiteRect, type Piece, type PieceType } from "../data/build";
import { suiteFrame } from "../data/suite-plans";
import type { Warehouse } from "../data/warehouse";
import { AsciiFrame } from "./AsciiFrame";
import { PIECE_COLOR } from "./SuiteSettings";

/**
 * ARRANGE (user, Dec 23: "suites should be able to place objects anywhere on their floor plan with different configs"):
 * the suite from above. Drag any piece, or tap it and tap where it goes; turn it; send it to B1 or bring one up; keep up
 * to six arrangements and switch between them. Everything lands in the suite as you do it, and moving costs nothing.
 */
const amber = "#ffb347", cyan = "#5ae8ff";
const label = (t: string) => (catalogItem(t)?.label ?? t).toUpperCase();
const WHY = { outside: "THAT'S OUTSIDE YOUR SUITE", door: "KEEP THE FRONT DOOR CLEAR", taken: "SOMETHING IS ALREADY THERE" } as const;

function Picture({ slotId, pieces, small }: { slotId: string; pieces: readonly Piece[]; small?: boolean }) {
  const r = suiteRect(slotId)!, f = suiteFrame(slotId)!, d = f.at(f.aisle, -1);
  const flat = (t: string) => t.startsWith("rug");
  return (
    <>
      <rect x={r.x0 - 0.5} y={r.y0 - 0.5} width={r.x1 - r.x0 + 2} height={r.y1 - r.y0 + 2} fill="#0d0f14" stroke="#6b5433" strokeWidth={0.5} />
      {!small && Array.from({ length: r.x1 - r.x0 }, (_, i) => <line key={`v${i}`} x1={r.x0 + i + 1} x2={r.x0 + i + 1} y1={r.y0} y2={r.y1 + 1} stroke="#1b1e26" strokeWidth={0.05} />)}
      {!small && Array.from({ length: r.y1 - r.y0 }, (_, i) => <line key={`h${i}`} y1={r.y0 + i + 1} y2={r.y0 + i + 1} x1={r.x0} x2={r.x1 + 1} stroke="#1b1e26" strokeWidth={0.05} />)}
      <rect x={f.face === "e" || f.face === "w" ? d.x : d.x - 1} y={f.face === "e" || f.face === "w" ? d.y - 1 : d.y} width={f.face === "e" || f.face === "w" ? 1 : 3} height={f.face === "e" || f.face === "w" ? 3 : 1} fill="#35ff6a" opacity={0.8} />
      {[...pieces].sort((a, b) => Number(flat(b.type)) - Number(flat(a.type))).map((p) => <Shape key={p.id} p={p} />)}
    </>
  );
}
/** One piece: its tiles, and a light edge on the side it faces. */
function Shape({ p, mark, ghost }: { p: Piece; mark?: string; ghost?: boolean }) {
  const t = footprint(p), x0 = Math.min(...t.map((q) => q.x)), y0 = Math.min(...t.map((q) => q.y)), w = Math.max(...t.map((q) => q.x)) - x0 + 1, h = Math.max(...t.map((q) => q.y)) - y0 + 1;
  const rug = p.type.startsWith("rug"), bare = /^(wall|door)/.test(p.type), up = p.type.endsWith("v");
  const thin = bare ? { x: up ? x0 + 0.3 : x0, y: up ? y0 : y0 + 0.3, w: up ? 0.4 : 1, h: up ? 1 : 0.4 } : { x: x0 + 0.08, y: y0 + 0.08, w: w - 0.16, h: h - 0.16 };
  const f = p.face ?? restFace(p.type);
  const edge = f === "n" ? [x0 + 0.2, y0 + 0.12, w - 0.4, 0.16] : f === "s" ? [x0 + 0.2, y0 + h - 0.28, w - 0.4, 0.16] : f === "w" ? [x0 + 0.12, y0 + 0.2, 0.16, h - 0.4] : [x0 + w - 0.28, y0 + 0.2, 0.16, h - 0.4];
  return (
    <g opacity={ghost ? 0.6 : 1}>
      <rect x={thin.x} y={thin.y} width={thin.w} height={thin.h} rx={0.12} fill={PIECE_COLOR[p.type] ?? "#888"} opacity={rug ? 0.55 : 1} stroke={mark} strokeWidth={mark ? 0.28 : 0} />
      {!bare && !rug && <rect x={edge[0]} y={edge[1]} width={edge[2]} height={edge[3]} fill="#fff6dc" opacity={0.75} />}
    </g>
  );
}

export function ArrangePanel({ slotId, built, warehouse, busy, saved, onChange, onSave, onUse, onRename, onDelete, onClose, say }: {
  slotId: string; built: readonly Piece[]; warehouse: Warehouse; /** a crew is still building here */ busy: boolean; saved: readonly Arrangement[];
  onChange: (built: Piece[], warehouse?: Warehouse) => void; onSave: () => void; onUse: (a: Arrangement) => void; onRename: (id: string, name: string) => void; onDelete: (id: string) => void; onClose: () => void; say: (ok: boolean, text?: string) => void;
}) {
  const r = suiteRect(slotId), svgRef = useRef<SVGSVGElement | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  /** a piece from B1 waiting for a spot */
  const [bring, setBring] = useState<PieceType | null>(null);
  const [drag, setDrag] = useState<{ id: string; dx: number; dy: number; x: number; y: number; moved: boolean } | null>(null);
  if (!r || !suiteFrame(slotId)) return null;
  const here = built.filter((p) => p.x >= r.x0 && p.x <= r.x1 && p.y >= r.y0 && p.y <= r.y1);
  const picked = here.find((p) => p.id === sel);
  const stuck = sealedOff(slotId, here);
  const chip = (on = false, c = amber) => ({ background: on ? "#2a1d08" : "#05060a", color: c, border: `1px solid ${on ? c : "#6b5433"}`, minHeight: 40 });
  const tileOf = (e: { clientX: number; clientY: number }) => { const s = svgRef.current, m = s?.getScreenCTM(); if (!s || !m) return null; const q = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return { x: Math.floor(q.x), y: Math.floor(q.y) }; };
  const swap = (next: Piece) => onChange(built.map((p) => (p.id === next.id ? next : p)));
  const put = (p: Piece, x: number, y: number) => {
    if (busy) { say(false, "LET THE CREW FINISH FIRST"); return; }
    const next = { ...p, x, y }, no = cantStand(slotId, here, next);
    if (no) { say(false, WHY[no]); return; }
    say(true); swap(next);
  };
  const down = (e: React.PointerEvent) => {
    const t = tileOf(e); if (!t) return;
    if (bring) {
      if (busy) { say(false, "LET THE CREW FINISH FIRST"); return; }
      const p: Piece = { id: nextId(built), type: bring, x: t.x, y: t.y }, no = cantStand(slotId, here, p), n = warehouse[bring] ?? 0;
      if (no) { say(false, WHY[no]); return; }
      if (n <= 0) { setBring(null); return; }
      const wh = { ...warehouse, [bring]: n - 1 }; if (!wh[bring]) delete wh[bring];
      say(true); onChange([...built, p], wh); setSel(p.id); if (n <= 1) setBring(null);
      return;
    }
    const hit = pieceAt(here, t.x, t.y);
    if (hit && hit.id !== sel) { setSel(hit.id); }
    const p = hit ?? null;
    if (p) { (e.target as Element).setPointerCapture?.(e.pointerId); setDrag({ id: p.id, dx: p.x - t.x, dy: p.y - t.y, x: p.x, y: p.y, moved: false }); }
    else if (picked) put(picked, t.x, t.y);
  };
  const move = (e: React.PointerEvent) => { if (!drag) return; const t = tileOf(e); if (!t) return; const x = t.x + drag.dx, y = t.y + drag.dy; if (x !== drag.x || y !== drag.y) setDrag({ ...drag, x, y, moved: true }); };
  const up = () => { const d = drag; setDrag(null); const p = d && built.find((q) => q.id === d.id); if (d?.moved && p && (p.x !== d.x || p.y !== d.y)) put(p, d.x, d.y); };
  const ghost = drag?.moved ? here.find((p) => p.id === drag.id) : undefined;
  const g = ghost && drag ? { ...ghost, x: drag.x, y: drag.y } : null;
  const turn = () => { if (!picked) return; if (busy) { say(false, "LET THE CREW FINISH FIRST"); return; } let n = turned(picked); for (let i = 0; i < 3 && cantStand(slotId, here, n); i++) n = turned(n); const no = cantStand(slotId, here, n); if (no) { say(false, "NO ROOM TO TURN IT"); return; } say(true); swap(n); };
  const store = () => { if (!picked) return; if (busy) { say(false, "LET THE CREW FINISH FIRST"); return; } say(true); onChange(built.filter((p) => p.id !== picked.id), { ...warehouse, [picked.type]: (warehouse[picked.type] ?? 0) + 1 }); setSel(null); };
  const waiting = Object.entries(warehouse).filter(([t, n]) => (n ?? 0) > 0 && catalogItem(t)) as Array<[PieceType, number]>;
  const mine = saved.filter((a) => a.slotId === slotId);
  return (
    <div className="pointer-events-auto absolute inset-x-0 top-14 z-30 mx-auto w-[min(640px,calc(100vw-12px))]" data-testid="panel-arrange">
      <AsciiFrame title="ARRANGE" onClose={onClose}>
        <div className="max-h-[calc(100dvh-170px)] space-y-2 overflow-y-auto font-mono text-[11px] text-[#ffb347]">
          <svg ref={svgRef} viewBox={`${r.x0 - 1.5} ${r.y0 - 1.5} ${r.x1 - r.x0 + 4} ${r.y1 - r.y0 + 4}`} className="w-full" style={{ maxHeight: "46dvh", background: "#07080c", touchAction: "none", cursor: bring || picked ? "crosshair" : "grab" }} data-testid="arrange-plan" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={() => setDrag(null)}>
            <Picture slotId={slotId} pieces={ghost ? here.filter((p) => p.id !== ghost.id) : here} />
            {stuck.map((p) => <Shape key={`s${p.id}`} p={p} mark="#ff5a4a" />)}
            {picked && !g && <Shape p={picked} mark={cyan} />}
            {g && <Shape p={g} ghost mark={cantStand(slotId, here, g) ? "#ff5a4a" : "#5dff7a"} />}
          </svg>
          <div className="flex min-h-[40px] items-center gap-1.5">
            <span className="min-w-0 flex-1 truncate" style={{ color: picked || bring ? cyan : "#a8864f" }} data-testid="arrange-picked">{bring ? `TAP WHERE THE ${label(bring)} GOES` : picked ? label(picked.type) : busy ? "THE CREW IS STILL BUILDING" : "DRAG A PIECE, OR TAP IT"}</span>
            {bring ? <button type="button" className="px-3" style={chip()} onClick={() => setBring(null)}>CANCEL</button> : <>
              <button type="button" className="px-3" style={{ ...chip(), opacity: picked ? 1 : 0.4 }} disabled={!picked} data-testid="arrange-turn" onClick={turn}>↻ TURN</button>
              <button type="button" className="px-3" style={{ ...chip(), opacity: picked ? 1 : 0.4 }} disabled={!picked} data-testid="arrange-store" onClick={store}>TO B1</button></>}
          </div>
          {stuck.length > 0 && <p className="text-[#ff7a6a]" data-testid="arrange-stuck">{stuck.length === 1 ? `NOBODY CAN REACH THE ${label(stuck[0].type)}` : `NOBODY CAN REACH ${stuck.length} PIECES`} (RED)</p>}
          {waiting.length > 0 && <div>
            <div className="pb-1 text-[10px] tracking-[0.3em] text-[#a8864f]">WAITING IN B1 · TAP TO BRING UP</div>
            <div className="flex flex-wrap gap-1">{waiting.map(([t, n]) => <button key={t} type="button" className="px-2" style={chip(bring === t, bring === t ? cyan : amber)} data-testid={`arrange-bring-${t}`} onClick={() => { setSel(null); setBring(bring === t ? null : t); }}>{label(t)} ×{n}</button>)}</div>
          </div>}
          <div>
            <div className="pb-1 text-[10px] tracking-[0.3em] text-[#a8864f]">SAVED ARRANGEMENTS</div>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
              {mine.map((a) => (
                <div key={a.id} className="space-y-1 p-1" style={{ border: "1px solid #6b5433" }} data-testid={`arrangement-${a.id}`}>
                  <svg viewBox={`${r.x0 - 1} ${r.y0 - 1} ${r.x1 - r.x0 + 3} ${r.y1 - r.y0 + 3}`} className="w-full" style={{ height: 64, background: "#07080c" }}><Picture slotId={slotId} pieces={a.pieces} small /></svg>
                  <input defaultValue={a.name} maxLength={18} aria-label="Arrangement name" className="w-full bg-black px-1 py-1 text-[11px] uppercase text-[#ffe2b0]" style={{ border: "1px solid #3a2c18" }} onBlur={(e) => { const n = e.target.value.trim().toUpperCase(); if (n && n !== a.name) onRename(a.id, n); }} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
                  <div className="flex gap-1"><button type="button" className="flex-1" style={chip()} data-testid={`arrange-use-${a.id}`} onClick={() => { if (busy) { say(false, "LET THE CREW FINISH FIRST"); return; } setSel(null); onUse(a); }}>USE</button><button type="button" className="px-3" style={chip()} aria-label="Delete arrangement" onClick={() => onDelete(a.id)}>✕</button></div>
                </div>
              ))}
            </div>
            <button type="button" className="mt-1.5 w-full" style={{ ...chip(mine.length < ARRANGE_MAX), opacity: mine.length < ARRANGE_MAX ? 1 : 0.4 }} disabled={mine.length >= ARRANGE_MAX || !here.length} data-testid="arrange-save" onClick={onSave}>SAVE THIS ARRANGEMENT · {mine.length}/{ARRANGE_MAX}</button>
          </div>
        </div>
      </AsciiFrame>
    </div>
  );
}
