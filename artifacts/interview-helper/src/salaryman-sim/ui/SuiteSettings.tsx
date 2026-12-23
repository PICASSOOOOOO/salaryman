import { useEffect, useState } from "react";
import { freeInSuite, gearPlan, jobEnds, whereInSuite, refundOf, RETURN_FEE, type PlanOrder, PLANS, planById, planPieces, planQuote, upgradeQuote, suiteFrame, type PlanId, type PlanJob, type PlanOptions, type SuiteTemplate } from "../data/suite-plans";
import { AsciiFrame } from "./AsciiFrame";
import type { SuiteCard } from "../data/shared-suites";
import { catalogItem } from "../data/build";

/**
 * SUITE SETTINGS (user, Dec 18): everything about one suite you hold, private, opened only from inside the suite (the ⚙
 * button there, or TERMINAL LINK while you stand in it). Floor plans a crew builds over a few hours, the business and
 * logo over the door, templates to copy a suite's setup onto another, and fine-tuning by hand.
 */
export function SuiteSettings({ onArrange, companyBill, onCompanyBill, team, onAssign, parkCode, onNewParkCode, onPrivacy, officeLock = "none", onOfficeLock, slotId, suiteLabel, warehouse, job, now, businesses, business, logoImage, card, onCard, templates, onBuild, onPullTeam, built, onPlaceGear, order, onReturn, onCancelBuild, onName, onLogo, onSaveTemplate, onApplyTemplate, onDeleteTemplate, onRenameTemplate, onHand, onLeave, onClose }: {
  /** move, turn and store any piece, and keep several arrangements */ onArrange?: () => void;
  /** save and quit from the office: bed, restroom or home (user, Dec 22) */ onLeave?: () => void;
  /** frost a room behind one of your doors, or clear it */ onPrivacy?: (doorId: string, on: boolean) => void;
  slotId: string; suiteLabel: string; warehouse: Partial<Record<string, number>>; job: PlanJob | null; now: number;
  businesses: string[]; business?: string; logoImage?: string; templates: SuiteTemplate[];
  card?: SuiteCard; onCard: (c: SuiteCard) => void;
  onBuild: (plan: PlanId, opts: PlanOptions) => void; order: PlanOrder | null; onReturn: () => void; built: ReadonlyArray<{ id?: string; type: string; x: number; y: number; plate?: string; priv?: boolean; occName?: string }>; onPlaceGear: (place?: Array<{ type: string; x: number; y: number }>) => void; onPullTeam: () => Promise<{ count: number; org: string } | null>; onCancelBuild: () => void; onName: (b: string) => void; onLogo: (dataUrl: string) => void;
  parkCode?: string; onNewParkCode?: () => void;
  companyBill?: { balance: number; on: boolean } | null; onCompanyBill?: (on: boolean) => void;
  team?: Array<{ pick: string; name: string }> | null; onAssign?: (doorId: string, pick: string | null) => void;
  officeLock?: string; onOfficeLock?: (v: "none" | "pin" | "keycard" | "fingerprint" | "face") => void;
  onSaveTemplate: () => void; onApplyTemplate: (t: SuiteTemplate) => void; onDeleteTemplate: (id: string) => void; onRenameTemplate?: (id: string, name: string) => void; onHand: () => void; onClose: () => void;
}) {
  const [moves, setMoves] = useState<Record<number, { x: number; y: number }>>({});
  const [moving, setMoving] = useState<number | null>(null);
  const amber = "#ffb347";
  const btn = "block w-full px-2 py-1.5 text-left text-[11px] tracking-[0.1em]";
  const dark = { background: "#05060a", color: amber, border: "1px solid #6b5433" };
  const head = "pt-2 text-[10px] tracking-[0.3em] text-[#a8864f]";
  const building = job && job.slotId === slotId && job.done < job.pieces.length;
  const hhmm = (ms: number) => { const m = Math.max(0, Math.ceil(ms / 60000)); return `${Math.floor(m / 60)}H ${m % 60}M`; };
  return (
    <div className="pointer-events-auto absolute inset-x-0 top-14 z-30 mx-auto w-[min(520px,calc(100vw-16px))]" data-testid="panel-suite-settings">
      <AsciiFrame title={`⚙ SUITE ${suiteLabel}`} onClose={onClose}>
        <div className="max-h-[min(70vh,calc(100dvh-290px))] space-y-1 overflow-y-auto font-mono text-[#ffb347]">
          <p className="text-[10px] text-[#a8864f]">PRIVATE · ONLY YOU, ONLY FROM INSIDE</p>
          {onLeave && <button data-testid="button-suite-leave" className="w-full rounded border border-[#ffb347] bg-black px-2 py-2 text-left text-[11px] tracking-[0.15em] text-[#ffb347]" onClick={onLeave}>CALL IT A DAY · BED, RESTROOM OR HOME · SAVE &amp; EXIT</button>}

          <div className={head}>FLOOR PLAN</div>
          {companyBill && onCompanyBill && (
            <div className="grid grid-cols-2 gap-1" data-testid="section-company-bill">
              {[false, true].map((on) => (
                <button key={String(on)} type="button" className="px-1 py-1.5 text-[10px] tracking-[0.06em]" style={{ background: companyBill.on === on ? "#2a1d08" : "#05060a", color: amber, border: `1px solid ${companyBill.on === on ? amber : "#6b5433"}` }} data-testid={on ? "button-bill-company" : "button-bill-me"} onClick={() => onCompanyBill(on)}>
                  {on ? `BILL THE COMPANY · ƒ${Math.round(companyBill.balance).toLocaleString("en-US")}` : "PAY MYSELF"}
                </button>
              ))}
            </div>
          )}
          {building ? (
            <div className="space-y-1 text-[11px]" data-testid="text-build-progress">
              <p>B1 CONSTRUCTION IS BUILDING {planById(job.planId)?.name}</p>
              <p className="text-[#e8cfa0]">{job.done} / {job.pieces.length} PIECES UP · DONE IN {hhmm(jobEnds(job) - now)}</p>
              <div className="h-1.5 w-full" style={{ background: "#2a1d08" }}><div className="h-full" style={{ width: `${(job.done / Math.max(1, job.pieces.length)) * 100}%`, background: amber }} /></div>
              <button type="button" className={btn} style={dark} data-testid="button-build-cancel" onClick={onCancelBuild}>STOP THE CREW · KEEP WHAT IS UP</button>
              <p className="pt-1 text-[10px] text-[#a8864f]">CHANGE YOUR MIND? PICK ANOTHER LAYOUT; WHAT IS UP GOES BACK TO THE WAREHOUSE.</p>
            </div>
          ) : null}
          <PlanPicker slotId={slotId} warehouse={warehouse} built={built} current={order?.slotId === slotId ? order.planId : undefined} onBuild={onBuild} onPullTeam={onPullTeam} />
          {order && (
            <button type="button" className={btn} style={dark} data-testid="button-return-layout" onClick={onReturn}>
              RETURN {planById(order.planId)?.name} · ƒ{refundOf(order).toLocaleString()} BACK
              <span className="block text-[10px] normal-case text-[#a8864f]">{Math.round(RETURN_FEE * 100)}% restocking fee, crew hours not refunded; pieces from your warehouse go back there</span>
            </button>
          )}
          {onArrange && <button type="button" className={btn} style={{ ...dark, border: `1px solid ${amber}` }} data-testid="button-suite-arrange" onClick={onArrange}>ARRANGE · MOVE ANYTHING ANYWHERE, SAVE YOUR LAYOUTS</button>}
          <button type="button" className={btn} style={dark} data-testid="button-suite-hand" onClick={onHand}>BUY AND BUILD PIECE BY PIECE</button>

          <div className={head}>YOUR GEAR · B1 WAREHOUSE</div>
          {(() => {
            const waiting = Object.entries(warehouse).filter(([, n]) => (n ?? 0) > 0);
            const g0 = gearPlan(slotId, built, warehouse);
            const g = { ...g0, place: g0.place.map((p, i) => ({ ...p, ...(moves[i] ?? {}) })) };
            return (
              <div className="space-y-1" data-testid="section-gear">
                {waiting.length ? <p className="text-[11px] text-[#e8cfa0]">{waiting.map(([t, n]) => `${(catalogItem(t)?.label ?? t.toUpperCase())} ×${n}`).join(" · ")}</p>
                  : <p className="text-[10px] text-[#a8864f]">NOTHING WAITING. BUY GEAR AT HAUS NOIR (FURNITURE, CLOSETS, LOCKERS, COOLERS), VOLTAGE ALLEY (TERMINALS, TVS, VEND KING, CASH MACHINES), WEFT & WARP (RUGS), MILLWRIGHT & CO. (FACTORY MACHINES) OR IRONCLAD TOOLWORKS (SAFES); IT SHIPS TO THE B1 WAREHOUSE AND WAITS FOR YOU HERE.</p>}
                {(g.place.length > 0 || g.upgrade.length > 0) && (
                  <>
                    <AsciiPlan slotId={slotId} pieces={[...built.filter((b) => !g.upgrade.some((u) => u.x === b.x && u.y === b.y))]} extra={[...g.place, ...g.upgrade.map((u) => ({ type: "deskterm", x: u.x, y: u.y }))]} selected={moving ?? undefined}
                      onTile={moving === null ? undefined : (x, y) => { if (!freeInSuite(slotId, [...built, ...g.place.filter((_, i) => i !== moving)], x, y)) return; setMoves((m) => ({ ...m, [moving]: { x, y } })); setMoving(null); }} />
                    {g.place.map((p, i) => (
                      <button key={i} type="button" className="flex w-full items-center gap-2 px-2 py-1 text-left text-[11px]" style={{ background: moving === i ? "#0c2a30" : "#05060a", color: "#5ae8ff", border: "1px solid #1d4a52" }} data-testid={`gear-row-${i}`} onClick={() => setMoving(moving === i ? null : i)}>
                        <span className="w-4">{i + 1}</span><span>{(catalogItem(p.type)?.label ?? p.type).toUpperCase()}</span><span className="ml-auto text-[10px] text-[#a8864f]">{moving === i ? "TAP A SPOT IN THE PICTURE" : `${whereInSuite(slotId, built, p)} · MOVE`}</span>
                      </button>
                    ))}
                    {g.upgrade.length > 0 && <p className="text-[10px] text-[#5ae8ff]">{g.upgrade.length} TERMINAL{g.upgrade.length > 1 ? "S" : ""} GO ON YOUR DESKS</p>}
                    <p className="text-[10px] text-[#a8864f]">NUMBERED: WHERE THE CREW PUTS EACH PIECE. RADIOS AND TVS GO BESIDE A SOFA, TABLE OR DESK. TAP A ROW, THEN A SPOT, TO MOVE IT.{g.leftover > 0 ? ` ${g.leftover} STAY IN THE WAREHOUSE (NO ROOM).` : ""}</p>
                    <button type="button" className={btn} style={{ ...dark, border: `1px solid ${amber}` }} data-testid="button-place-gear" onClick={() => { onPlaceGear(g.place); setMoves({}); setMoving(null); }}>PLACE MY GEAR</button>
                  </>
                )}
              </div>
            );
          })()}

          {(() => {
            const doors = built.filter((b) => (b.type === "door" || b.type === "doorv") && b.plate);
            if (!doors.length) return null;
            return (<>
              <div className={head}>PRIVACY</div>
              <p className="text-[10px] text-[#a8864f]">A FROSTED ROOM IS FOGGED TO ANYONE OUTSIDE IT. NOBODY SEES IN, EVERY PLAYER INCLUDED.</p>
              <div className="grid grid-cols-2 gap-1" data-testid="section-privacy">
                {doors.map((d) => (
                  <button key={d.id ?? `${d.x},${d.y}`} type="button" className="px-1 py-1.5 text-[10px] tracking-[0.06em] text-left" style={{ background: d.priv ? "#2a1d08" : "#05060a", color: amber, border: `1px solid ${d.priv ? amber : "#6b5433"}` }} data-testid={`button-privacy-${d.id}`} onClick={() => d.id && onPrivacy?.(d.id, !d.priv)}>
                    {`${d.plate} · ${d.priv ? "FROSTED" : "CLEAR"}`}
                  </button>
                ))}
              </div>
            </>);
          })()}

          {(() => {
            // (user, Dec 21) whose office each one is: it opens for them, and the bell reaches them
            const offices = built.filter((b) => (b.type === "door" || b.type === "doorv") && b.plate && /OFFICE|CEO/.test(b.plate));
            if (!offices.length || !onAssign) return null;
            return (<div className="space-y-1" data-testid="section-offices">
              <div className={head}>WHOSE OFFICE</div>
              <p className="text-[10px] text-[#a8864f]">GIVE AN OFFICE TO SOMEONE IN YOUR COMPANY. ITS DOOR OPENS FOR THEM AND THEIR NAME GOES ON IT.</p>
              {team === null && <p className="text-[10px] text-[#a8864f]">LOADING YOUR TEAM…</p>}
              {offices.map((d) => (
                <label key={d.id} className="flex items-center justify-between gap-2 text-[10px] tracking-[0.06em]" style={{ color: amber }}>
                  <span className="truncate">{d.plate}</span>
                  <select data-testid={`select-office-${d.id}`} className="max-w-[55%] px-1 py-1 text-[10px]" style={{ background: "#05060a", color: amber, border: "1px solid #6b5433" }}
                    value={(team ?? []).find((t) => t.name === d.occName)?.pick ?? ""}
                    onChange={(e) => d.id && onAssign(d.id, e.target.value || null)}>
                    <option value="">{d.occName && !(team ?? []).some((t) => t.name === d.occName) ? d.occName : "NOBODY"}</option>
                    {(team ?? []).map((t) => <option key={t.pick} value={t.pick}>{t.name}</option>)}
                  </select>
                </label>
              ))}
            </div>);
          })()}

          {built.some((p) => p.plate === "PARKING") && parkCode && (
            <div className="space-y-1" data-testid="section-parking">
              <div className={head}>PARKING</div>
              <div className="flex items-center justify-between text-[12px] text-[#e8cfa0]"><span>GUEST CODE <span className="tracking-[0.3em] text-[#ffb347]" data-testid="text-park-code">{parkCode}</span></span>
                <button type="button" className="px-2 py-1 text-[10px] tracking-[0.1em]" style={{ background: "#05060a", color: "#ffb347", border: "1px solid #6b5433" }} data-testid="button-new-park-code" onClick={() => onNewParkCode?.()}>NEW CODE</button></div>
              <p className="text-[10px] normal-case text-[#a8864f]">Your rides always get in. Give guests this code; they type it at the garage door once. A new code locks out old guests.</p>
            </div>
          )}
          <div className={head}>OFFICE DOORS</div>
          <p className="text-[10px] text-[#a8864f]">DOORS INSIDE YOUR SUITE OPEN BY THEMSELVES FOR ANYONE CLEARED. STAFF GET THE PIN AND THE KEYCARD, NEVER YOUR FACE OR FINGER.</p>
          <div className="grid grid-cols-3 gap-1" data-testid="section-office-lock">
            {([["none", "OPEN"], ["pin", "PIN CODE"], ["keycard", "KEYCARD"], ["fingerprint", "FINGERPRINT"], ["face", "FACE SCAN"]] as const).map(([v, label]) => (
              <button key={v} type="button" className="px-1 py-1.5 text-[10px] tracking-[0.08em]" style={{ background: officeLock === v ? "#2a1d08" : "#05060a", color: amber, border: `1px solid ${officeLock === v ? amber : "#6b5433"}` }} data-testid={`button-lock-${v}`} onClick={() => onOfficeLock?.(v)}>{officeLock === v ? "● " : ""}{label}</button>
            ))}
          </div>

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
            <TemplateRow key={t.id} t={t} btn={btn} dark={dark} onApply={() => onApplyTemplate(t)} onDelete={() => onDeleteTemplate(t.id)} onRename={(n) => onRenameTemplate?.(t.id, n)} />
          ))}
          <p className="text-[10px] text-[#a8864f]">A TEMPLATE PUTS ITS PLAN, BUSINESS AND LOGO ON ANY SUITE YOU HOLD.</p>
        </div>
      </AsciiFrame>
    </div>
  );
}

export const PIECE_COLOR: Record<string, string> = {
  wall: "#c9b48a", wallv: "#c9b48a", door: "#35ff6a", doorv: "#35ff6a", desk: "#ffb347", deskterm: "#7dff9a", terminal: "#7dff9a", deskamber: "#ffcf7a", termamber: "#ffcf7a", deskcyan: "#8ff6ff", termcyan: "#8ff6ff", deskatomic: "#c4ff8f", termatomic: "#c4ff8f", deskblack: "#ff7070", termblack: "#ff7070", chair: "#a8864f", sofa: "#d65a7a", table: "#8a6a3a",
  rug: "#8a1e2a", rugsm: "#a0442a", lamp: "#ffe27a", cooler: "#5ad6ff", plant: "#5fd068", radio: "#c77dff", tv: "#6ab8ff", atm: "#ffd700", vending: "#ff5f5f", safe: "#9aa4b0", safesm: "#b8c0c8", safebig: "#7f8b99", locker: "#6aa8c0", closet: "#a8784a", stereo: "#c77dff", bar: "#b0582a", stool: "#a8864f", pooltable: "#2e8b57", arcade: "#ff4fd8", copier: "#d8d2c0", console: "#8fd3a0", fax: "#c8c2b0", payphone: "#4fc3ff", workbench: "#b07a3a", packer: "#c8a060", conveyor: "#5a6270", drillpress: "#ff9a1f", lathe: "#e0702a",
};
/** A small drawing of the suite from above, the door marked; `extra` pieces glow (where the crew will put new gear). */
export function AsciiPlan({ slotId, pieces, extra = [], small, selected, onTile }: { slotId: string; pieces: ReadonlyArray<{ type: string; x: number; y: number }>; extra?: ReadonlyArray<{ type: string; x: number; y: number }>; small?: boolean; selected?: number; onTile?: (x: number, y: number) => void }) {
  const f = suiteFrame(slotId);
  if (!f) return null;
  const { rect } = f;
  const w = rect.x1 - rect.x0 + 1, h = rect.y1 - rect.y0 + 1;
  const door = f.at(f.aisle, -1);
  return (
    <svg viewBox={`-1 -1 ${w + 2} ${h + 2}`} className="w-full" style={{ maxHeight: small ? 64 : 240, background: "#07080c", cursor: onTile ? "crosshair" : undefined }} data-testid="plan-picture"
      onClick={onTile ? (e) => { const svg = e.currentTarget; const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const m = svg.getScreenCTM(); if (!m) return; const q = pt.matrixTransform(m.inverse()); onTile(rect.x0 + Math.floor(q.x), rect.y0 + Math.floor(q.y)); } : undefined}>
      <rect x={-0.5} y={-0.5} width={w + 1} height={h + 1} fill="#0d0f14" stroke="#6b5433" strokeWidth={0.5} />
      {pieces.map((p, i) => <rect key={`p${i}`} x={p.x - rect.x0 + 0.08} y={p.y - rect.y0 + 0.08} width={0.84} height={0.84} fill={PIECE_COLOR[p.type] ?? "#888"} />)}
      {extra.map((p, i) => (
        <g key={`e${i}`}>
          <rect x={p.x - rect.x0 - 0.05} y={p.y - rect.y0 - 0.05} width={1.1} height={1.1} fill={PIECE_COLOR[p.type] ?? "#5ae8ff"} stroke={selected === i ? "#ffffff" : "#5ae8ff"} strokeWidth={selected === i ? 0.4 : 0.25} />
          {!small && <text x={p.x - rect.x0 + 0.5} y={p.y - rect.y0 - 0.45} fontSize={1.6} textAnchor="middle" fill="#5ae8ff" fontFamily="monospace">{i + 1}</text>}
        </g>
      ))}
      <rect x={door.x - rect.x0 - 1} y={door.y - rect.y0} width={3} height={1} fill="#35ff6a" opacity={0.8} />
    </svg>
  );
}
export function PlanPicture({ slotId, plan, opts, small }: { slotId: string; plan: PlanId; opts: PlanOptions; small?: boolean }) {
  return <AsciiPlan slotId={slotId} pieces={planPieces(slotId, plan, opts)} small={small} />;
}

/** FLOOR PLAN: a dropdown of the plans, a picture of the one picked, its price and time, and its questions. */
function PlanPicker({ slotId, warehouse, built, current, onBuild, onPullTeam }: { slotId: string; warehouse: Partial<Record<string, number>>; built: ReadonlyArray<{ type: string; x: number; y: number }>; current?: PlanId; onBuild: (p: PlanId, o: PlanOptions) => void; onPullTeam: () => Promise<{ count: number; org: string } | null> }) {
  const amber = "#ffb347";
  const dark = { background: "#05060a", color: amber, border: "1px solid #6b5433" };
  const [pick, setPick] = useState<PlanId>(current ?? "team");
  const [open, setOpen] = useState(false);
  const [staff, setStaff] = useState(4);
  const [parking, setParking] = useState(true); // parking on by default (user, Dec 20: "Picasso still doesn't have a parking lot")
  const [pulled, setPulled] = useState<string | null>(null);
  const opts: PlanOptions = { staff, parking };
  const q = planQuote(slotId, pick, warehouse, opts);
  // piece by piece (user, Dec 20): with an office already standing, the price and time are only for what changes
  const uq = built.length ? upgradeQuote(slotId, pick, built, warehouse, opts) : null;
  const cost = (id: PlanId) => (built.length ? upgradeQuote(slotId, id, built, warehouse, opts) : planQuote(slotId, id, warehouse, opts));
  const plan = planById(pick)!;
  return (
    <div className="space-y-1.5">
      <button type="button" className="flex w-full items-center justify-between px-2 py-1.5 text-[11px] tracking-[0.1em]" style={dark} data-testid="select-plan" onClick={() => setOpen((v) => !v)}>
        <span>{plan.name}</span><span>{open ? "▴" : "▾"}</span>
      </button>
      {open && (
        <div className="space-y-px" style={{ border: "1px solid #6b5433" }}>
          {PLANS.map((p) => (
            <button key={p.id} type="button" className="flex w-full items-center gap-2 px-2 py-1.5 text-left text-[11px]" style={{ background: p.id === pick ? "#2a1d08" : "#05060a", color: amber }} data-testid={`option-plan-${p.id}`} onClick={() => { setPick(p.id); setOpen(false); }}>
              <span className="w-28 shrink-0"><PlanPicture slotId={slotId} plan={p.id} opts={opts} small /></span>
              <span>{p.name}<span className="block text-[10px] text-[#a8864f]">ƒ{cost(p.id).total.toLocaleString()} · {cost(p.id).minutes} MIN{p.id === current ? " · CURRENT" : ""}</span></span>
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
      {pick !== "bare" && pick !== "showroom" && (
        <button type="button" className="block w-full px-2 py-1.5 text-left text-[11px] tracking-[0.1em]" style={{ ...dark, border: `1px solid ${parking ? amber : "#6b5433"}` }} data-testid="button-plan-parking" onClick={() => setParking((v) => !v)}>
          {parking ? "● " : "○ "}WITH PARKING<span className="block text-[10px] normal-case text-[#a8864f]">A garage in a front corner for your scooters, carts and cargo trucks. Locked to you and guests with your code.</span>
        </button>
      )}
      <div className="flex items-center justify-between text-[11px] text-[#e8cfa0]">
        <span data-testid="text-plan-cost">{uq ? `ƒ${uq.total.toLocaleString()} · ${uq.keep.length} STAY · ${uq.add.length} NEW${uq.removed.length ? ` · ${uq.removed.length} TO B1` : ""} · ABOUT ${uq.minutes} MIN` : `ƒ${q.total.toLocaleString()} · ABOUT ${q.minutes} MIN · ${q.pieces.length} PIECES`}</span>
        <span data-testid="text-plan-seats" className="text-[#9be38d]">SEATS {q.pieces.filter((p) => p.type === "desk").length} STAFF</span>
      </div>
      <button type="button" className="block w-full px-2 py-1.5 text-center text-[11px] tracking-[0.15em]" style={{ ...dark, border: `1px solid ${amber}` }} data-testid="button-build-plan" onClick={() => onBuild(pick, opts)}>{uq ? (uq.add.length || uq.removed.length ? "UPGRADE · BUILD ONLY WHAT'S NEW" : "NOTHING TO CHANGE") : "BUILD THIS PLAN"}</button>
    </div>
  );
}

/** one saved template (user, Dec 18: "when I save a template I can't name it", and applying it by accident restarted
 *  the build): the name is typed in place, and applying asks for a second tap */
function TemplateRow({ t, btn, dark, onApply, onDelete, onRename }: { t: SuiteTemplate; btn: string; dark: React.CSSProperties; onApply: () => void; onDelete: () => void; onRename: (name: string) => void }) {
  const [armed, setArmed] = useState(false);
  const [name, setName] = useState(t.name);
  useEffect(() => { if (!armed) return; const k = window.setTimeout(() => setArmed(false), 4000); return () => window.clearTimeout(k); }, [armed]);
  return (
    <div className="flex flex-col gap-1 rounded border border-[#d9a441]/40 p-1">
      <div className="flex gap-1">
        <input value={name} maxLength={28} onChange={(e) => setName(e.target.value)} onBlur={() => { const n = name.trim().toUpperCase(); if (n && n !== t.name) onRename(n); else setName(t.name); }}
          onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
          className="min-w-0 flex-1 bg-black px-2 py-1 font-mono text-[12px] uppercase text-[#f2c46b] outline-none" style={{ border: "1px solid #d9a44166" }} aria-label="Template name" />
        <button type="button" className="px-2 text-[11px]" style={dark} onClick={onDelete} aria-label="Delete template">✕</button>
      </div>
      <button type="button" className={btn} style={dark} data-testid={`button-template-apply-${t.id}`} onClick={() => { if (armed) { setArmed(false); onApply(); } else setArmed(true); }}>
        {armed ? "TAP AGAIN TO APPLY" : "APPLY"} <span className="text-[#a8864f]">· {planById(t.planId)?.name}{t.business ? ` · ${t.business.toUpperCase()}` : ""}</span>
      </button>
    </div>
  );
}
