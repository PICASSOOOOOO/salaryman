import React, { useState } from "react";
import { gearPlan, PLANS, planById, planPieces, planQuote, suiteFrame, type PlanId, type PlanJob, type PlanOptions, type SuiteTemplate } from "../data/suite-plans";
import { AsciiFrame } from "./AsciiFrame";
import type { SuiteCard } from "../data/shared-suites";
import { catalogItem } from "../data/build";

/**
 * SUITE SETTINGS (user, Dec 18): everything about one suite you hold, private, opened only from inside the suite (the ⚙
 * button there, or TERMINAL LINK while you stand in it). Floor plans a crew builds over a few hours, the business and
 * logo over the door, templates to copy a suite's setup onto another, and fine-tuning by hand.
 */
export function SuiteSettings({ slotId, suiteLabel, warehouse, job, now, businesses, business, logoImage, card, onCard, templates, onBuild, onPullTeam, built, onPlaceGear, onCancelBuild, onName, onLogo, onSaveTemplate, onApplyTemplate, onDeleteTemplate, onHand, onClose }: {
  slotId: string; suiteLabel: string; warehouse: Partial<Record<string, number>>; job: PlanJob | null; now: number;
  businesses: string[]; business?: string; logoImage?: string; templates: SuiteTemplate[];
  card?: SuiteCard; onCard: (c: SuiteCard) => void;
  onBuild: (plan: PlanId, opts: PlanOptions) => void; built: ReadonlyArray<{ type: string; x: number; y: number }>; onPlaceGear: () => void; onPullTeam: () => Promise<{ count: number; org: string } | null>; onCancelBuild: () => void; onName: (b: string) => void; onLogo: (dataUrl: string) => void;
  onSaveTemplate: () => void; onApplyTemplate: (t: SuiteTemplate) => void; onDeleteTemplate: (id: string) => void; onHand: () => void; onClose: () => void;
}) {
  const amber = "#ffb347";
  const btn = "block w-full px-2 py-1.5 text-left text-[11px] tracking-[0.1em]";
  const dark = { background: "#05060a", color: amber, border: "1px solid #6b5433" };
  const head = "pt-2 text-[10px] tracking-[0.3em] text-[#a8864f]";
  const building = job && job.slotId === slotId && job.done < job.pieces.length;
  const hhmm = (ms: number) => { const m = Math.max(0, Math.ceil(ms / 60000)); return `${Math.floor(m / 60)}H ${m % 60}M`; };
  return (
    <div className="pointer-events-auto absolute inset-x-0 top-14 z-30 mx-auto w-[min(520px,calc(100vw-16px))]" data-testid="panel-suite-settings">
      <AsciiFrame title={`⚙ SUITE ${suiteLabel}`} onClose={onClose}>
        <div className="max-h-[70vh] space-y-1 overflow-y-auto font-mono text-[#ffb347]">
          <p className="text-[10px] text-[#a8864f]">PRIVATE · ONLY YOU, ONLY FROM INSIDE</p>

          <div className={head}>FLOOR PLAN</div>
          {building ? (
            <div className="space-y-1 text-[11px]" data-testid="text-build-progress">
              <p>B1 CONSTRUCTION IS BUILDING {planById(job.planId)?.name}</p>
              <p className="text-[#e8cfa0]">{job.done} / {job.pieces.length} PIECES UP · DONE IN {hhmm(job.endsAt - now)}</p>
              <div className="h-1.5 w-full" style={{ background: "#2a1d08" }}><div className="h-full" style={{ width: `${(job.done / Math.max(1, job.pieces.length)) * 100}%`, background: amber }} /></div>
              <button type="button" className={btn} style={dark} data-testid="button-build-cancel" onClick={onCancelBuild}>STOP THE CREW · KEEP WHAT IS UP</button>
            </div>
          ) : <PlanPicker slotId={slotId} warehouse={warehouse} onBuild={onBuild} onPullTeam={onPullTeam} />}
          <button type="button" className={btn} style={dark} data-testid="button-suite-hand" onClick={onHand}>FINE-TUNE BY HAND</button>

          <div className={head}>YOUR GEAR · B1 WAREHOUSE</div>
          {(() => {
            const waiting = Object.entries(warehouse).filter(([, n]) => (n ?? 0) > 0);
            const g = gearPlan(slotId, built, warehouse);
            return (
              <div className="space-y-1" data-testid="section-gear">
                {waiting.length ? <p className="text-[11px] text-[#e8cfa0]">{waiting.map(([t, n]) => `${(catalogItem(t)?.label ?? t.toUpperCase())} ×${n}`).join(" · ")}</p>
                  : <p className="text-[10px] text-[#a8864f]">NOTHING WAITING. BUY GEAR AT HAUS NOIR (FURNITURE, CLOSETS, LOCKERS, COOLERS), VOLTAGE ALLEY (TERMINALS, TVS, VEND KING, CASH MACHINES) OR IRONCLAD TOOLWORKS (SAFES); IT SHIPS TO THE B1 WAREHOUSE AND WAITS FOR YOU HERE.</p>}
                {(g.place.length > 0 || g.upgrade.length > 0) && (
                  <>
                    <AsciiPlan slotId={slotId} pieces={[...built.filter((b) => !g.upgrade.some((u) => u.x === b.x && u.y === b.y))]} extra={[...g.place, ...g.upgrade.map((u) => ({ type: "deskterm", ...u }))]} />
                    <p className="text-[10px] text-[#5ae8ff]">GLOWING: WHERE THE CREW PUTS IT{g.leftover > 0 ? ` · ${g.leftover} STAY IN THE WAREHOUSE (NO ROOM)` : ""}</p>
                    <button type="button" className={btn} style={{ ...dark, border: `1px solid ${amber}` }} data-testid="button-place-gear" onClick={onPlaceGear}>PLACE MY GEAR</button>
                  </>
                )}
              </div>
            );
          })()}

          <div className={head}>BUSINESS OVER THE DOOR</div>
          {businesses.length ? businesses.map((b) => (
            <button key={b} type="button" className={btn} style={dark} data-testid={`button-name-suite-${b}`} onClick={() => onName(b)}>{(business ?? "").toUpperCase() === b.toUpperCase() ? "● " : ""}{b.toUpperCase()}</button>
          )) : <p className="text-[11px] text-[#a8864f]">NO REGISTERED BUSINESS YET. REGISTER ONE AS AN ORG IN THE OFFICE.</p>}

          <div className={head}>LOGO</div>
          <div className="flex items-center gap-2">
            {logoImage ? <img src={logoImage} alt="" className="h-10 w-10 object-cover" /> : <span className="text-[11px] text-[#a8864f]">NONE YET · FROM YOUR BRAND KIT OR UPLOAD ONE</span>}
            <label className="ml-auto cursor-pointer px-2 py-1 text-[11px] tracking-[0.12em]" style={{ background: "#000", border: `1px solid ${amber}`, color: amber }} data-testid="button-logo-upload">
              {logoImage ? "REPLACE" : "UPLOAD"}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => {
                const f = e.currentTarget.files?.[0]; if (!f) return;
                const img = new Image(); const url = URL.createObjectURL(f);
                img.onload = () => {
                  const c = document.createElement("canvas"); c.width = c.height = 64;
                  const g = c.getContext("2d")!; const s0 = Math.min(img.width, img.height);
                  g.drawImage(img, (img.width - s0) / 2, (img.height - s0) / 2, s0, s0, 0, 0, 64, 64);
                  URL.revokeObjectURL(url); onLogo(c.toDataURL("image/webp", 0.85));
                };
                img.src = url;
              }} />
            </label>
          </div>

          <div className={head}>AT YOUR DOOR</div>
          <p className="text-[10px] text-[#a8864f]">WHAT VISITORS SEE: YOUR LOGO AND BUSINESS, THESE LINES, AND A DESK TO LEAVE A MESSAGE OR BOOK A VISIT. BOTH COME TO YOUR NOTIFICATIONS AND CALENDAR.</p>
          {(() => {
            const c: SuiteCard = card ?? { about: "", phone: "", access: "open" };
            const field = { background: "#000", color: "#ffe2b0", border: "1px solid #6b5433" };
            return (
              <div className="space-y-1">
                <textarea defaultValue={c.about} rows={2} maxLength={240} placeholder="WHAT YOU DO (ONE OR TWO LINES)" className="w-full p-2 text-[11px]" style={field} data-testid="input-card-about" onBlur={(e) => onCard({ ...c, about: e.target.value })} />
                <input defaultValue={c.phone} maxLength={24} placeholder="PHONE NUMBER (YOUR CALLL HOME LINE)" className="w-full p-2 text-[11px]" style={field} data-testid="input-card-phone" onBlur={(e) => onCard({ ...c, phone: e.target.value })} />
                <div className="flex gap-1">
                  {(["open", "appointment", "invite"] as const).map((a) => (
                    <button key={a} type="button" className="flex-1 px-1 py-1.5 text-[10px] tracking-[0.1em]" style={{ ...dark, ...(c.access === a ? { background: "#2a1d08", border: `1px solid ${amber}` } : {}) }} data-testid={`button-card-${a}`} onClick={() => onCard({ ...c, access: a })}>
                      {a === "open" ? "OPEN" : a === "appointment" ? "BY APPOINTMENT" : "BY INVITATION"}
                    </button>
                  ))}
                </div>
              </div>
            );
          })()}

          <div className={head}>TEMPLATES</div>
          <button type="button" className={btn} style={dark} data-testid="button-template-save" onClick={onSaveTemplate}>SAVE THIS SUITE AS A TEMPLATE</button>
          {templates.map((t) => (
            <div key={t.id} className="flex gap-1">
              <button type="button" className={btn} style={dark} data-testid={`button-template-apply-${t.id}`} onClick={() => onApplyTemplate(t)}>
                {t.name} <span className="text-[#a8864f]">· {planById(t.planId)?.name}{t.business ? ` · ${t.business.toUpperCase()}` : ""}</span>
              </button>
              <button type="button" className="px-2 text-[11px]" style={dark} onClick={() => onDeleteTemplate(t.id)} aria-label="Delete template">✕</button>
            </div>
          ))}
          <p className="text-[10px] text-[#a8864f]">A TEMPLATE PUTS ITS PLAN, BUSINESS AND LOGO ON ANY SUITE YOU HOLD.</p>
        </div>
      </AsciiFrame>
    </div>
  );
}

// the plan as true ASCII (user, Dec 18: "make this artwork true ASCII, it looks like just an overlay"): one character
// per tile, the walls drawn with box lines, the door left open, every piece its own glyph and colour
const GLYPH: Record<string, [string, string]> = {
  wall: ["▓", "#c9b48a"], door: ["▒", "#35ff6a"], desk: ["Π", "#ffb347"], deskterm: ["▣", "#7dff9a"], terminal: ["▣", "#7dff9a"],
  chair: ["h", "#c8965a"], sofa: ["Ш", "#ff6f91"], table: ["#", "#b08a52"], lamp: ["¤", "#ffe27a"], cooler: ["Ü", "#5ad6ff"],
  plant: ["♣", "#5fd068"], radio: ["♪", "#c77dff"], tv: ["▤", "#6ab8ff"], atm: ["$", "#ffd700"], vending: ["V", "#ff5f5f"],
  safe: ["■", "#9aa4b0"], locker: ["‖", "#6aa8c0"], closet: ["Ũ", "#a8784a"],
};
export function AsciiPlan({ slotId, pieces, extra = [] }: { slotId: string; pieces: ReadonlyArray<{ type: string; x: number; y: number }>; extra?: ReadonlyArray<{ type: string; x: number; y: number }> }) {
  const f = suiteFrame(slotId);
  if (!f) return null;
  const { rect } = f;
  const w = rect.x1 - rect.x0 + 1, h = rect.y1 - rect.y0 + 1;
  const door = f.at(f.aisle, -1);
  const cell = new Map<string, { ch: string; c: string; glow?: boolean }>();
  for (const p of pieces) { const g = GLYPH[p.type]; if (g) cell.set(`${p.x},${p.y}`, { ch: g[0], c: g[1] }); }
  for (const p of extra) { const g = GLYPH[p.type]; if (g) cell.set(`${p.x},${p.y}`, { ch: g[0], c: "#5ae8ff", glow: true }); }
  const rows: React.ReactNode[] = [];
  for (let y = rect.y0 - 1; y <= rect.y1 + 1; y++) {
    const line: React.ReactNode[] = [];
    for (let x = rect.x0 - 1; x <= rect.x1 + 1; x++) {
      const edgeX = x === rect.x0 - 1 || x === rect.x1 + 1, edgeY = y === rect.y0 - 1 || y === rect.y1 + 1;
      let ch = "·", c = "#2c2a26", glow = false;
      if (edgeX || edgeY) {
        const isDoor = Math.abs(x - door.x) <= 1 && Math.abs(y - door.y) <= 1 && (door.x === x || door.y === y);
        ch = isDoor ? "░" : edgeX && edgeY ? (y < rect.y0 ? (x < rect.x0 ? "╔" : "╗") : (x < rect.x0 ? "╚" : "╝")) : edgeX ? "║" : "═";
        c = isDoor ? "#35ff6a" : "#a8864f";
      } else {
        const k = cell.get(`${x},${y}`);
        if (k) { ch = k.ch; c = k.c; glow = !!k.glow; }
        else if ((x * 7 + y * 13) % 5 === 0) { ch = "."; c = "#3a352c"; }
      }
      line.push(<span key={x} style={{ color: c, textShadow: glow ? `0 0 6px ${c}` : c !== "#2c2a26" && c !== "#3a352c" && c !== "#a8864f" ? `0 0 3px ${c}88` : undefined }}>{ch}</span>);
    }
    rows.push(<div key={y}>{line}</div>);
  }
  return (
    <div className="overflow-x-auto" style={{ background: "#050505", padding: 6, border: "1px solid #3a2e1c" }}>
      <pre className="m-0 font-mono leading-[1.05]" style={{ fontSize: `clamp(6px, ${Math.floor(430 / (w + 2))}px, 12px)`, letterSpacing: 0 }} data-testid="ascii-plan">{rows}</pre>
    </div>
  );
}
export function PlanPicture({ slotId, plan, opts }: { slotId: string; plan: PlanId; opts: PlanOptions }) {
  return <AsciiPlan slotId={slotId} pieces={planPieces(slotId, plan, opts)} />;
}

/** FLOOR PLAN: a dropdown of the plans, a picture of the one picked, its price and time, and its questions. */
function PlanPicker({ slotId, warehouse, onBuild, onPullTeam }: { slotId: string; warehouse: Partial<Record<string, number>>; onBuild: (p: PlanId, o: PlanOptions) => void; onPullTeam: () => Promise<{ count: number; org: string } | null> }) {
  const amber = "#ffb347";
  const dark = { background: "#05060a", color: amber, border: "1px solid #6b5433" };
  const [pick, setPick] = useState<PlanId>("team");
  const [open, setOpen] = useState(false);
  const [staff, setStaff] = useState(4);
  const [pulled, setPulled] = useState<string | null>(null);
  const opts: PlanOptions = { staff };
  const q = planQuote(slotId, pick, warehouse, opts);
  const plan = planById(pick)!;
  return (
    <div className="space-y-1.5">
      <button type="button" className="flex w-full items-center justify-between px-2 py-1.5 text-[11px] tracking-[0.1em]" style={dark} data-testid="select-plan" onClick={() => setOpen((v) => !v)}>
        <span>{plan.name}</span><span>{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <div className="space-y-px" style={{ border: "1px solid #6b5433" }}>
          {PLANS.map((p) => (
            <button key={p.id} type="button" className="block w-full px-2 py-1 text-left text-[11px]" style={{ background: p.id === pick ? "#2a1d08" : "#05060a", color: amber }} data-testid={`option-plan-${p.id}`} onClick={() => { setPick(p.id); setOpen(false); }}>
              {p.name}
            </button>
          ))}
        </div>
      )}
      <PlanPicture slotId={slotId} plan={pick} opts={opts} />
      <p className="text-[10px] normal-case text-[#a8864f]">{plan.blurb}</p>
      {pick === "team" && (
        <div className="space-y-1">
          <div className="text-[10px] tracking-[0.2em] text-[#a8864f]">HOW MANY PEOPLE WORK HERE?</div>
          <div className="flex items-center gap-1">
            <button type="button" className="px-3 py-1 text-[12px]" style={dark} onClick={() => setStaff((v) => Math.max(1, v - 1))} aria-label="Fewer">−</button>
            <span className="w-10 text-center text-[13px] text-[#e8cfa0]" data-testid="text-staff">{staff}</span>
            <button type="button" className="px-3 py-1 text-[12px]" style={dark} onClick={() => setStaff((v) => Math.min(60, v + 1))} aria-label="More">+</button>
            <button type="button" className="ml-auto px-2 py-1 text-[10px] tracking-[0.1em]" style={dark} data-testid="button-pull-team" onClick={() => void onPullTeam().then((r) => { if (r) { setStaff(Math.max(1, r.count)); setPulled(`${r.count} ON ${r.org.toUpperCase()}'S RECORDS`); } else setPulled("COULDN'T READ YOUR ORG'S RECORDS"); })}>FROM MY ORG</button>
          </div>
          {pulled && <p className="text-[10px] text-[#a8864f]" data-testid="text-pulled">{pulled}</p>}
        </div>
      )}
      <div className="flex items-center justify-between text-[11px] text-[#e8cfa0]">
        <span>ƒ{q.total.toLocaleString()} · ABOUT {q.hours}H · {q.pieces.length} PIECES</span>
      </div>
      <button type="button" className="block w-full px-2 py-1.5 text-center text-[11px] tracking-[0.15em]" style={{ ...dark, border: `1px solid ${amber}` }} data-testid="button-build-plan" onClick={() => onBuild(pick, opts)}>BUILD THIS PLAN</button>
    </div>
  );
}
