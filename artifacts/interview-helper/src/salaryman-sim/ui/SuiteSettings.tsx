import { PLANS, planById, planQuote, type PlanId, type PlanJob, type SuiteTemplate } from "../data/suite-plans";
import { AsciiFrame } from "./AsciiFrame";
import type { SuiteCard } from "../data/shared-suites";

/**
 * SUITE SETTINGS (user, Dec 18): everything about one suite you hold, private, opened only from inside the suite (the ⚙
 * button there, or TERMINAL LINK while you stand in it). Floor plans a crew builds over a few hours, the business and
 * logo over the door, templates to copy a suite's setup onto another, and fine-tuning by hand.
 */
export function SuiteSettings({ slotId, suiteLabel, warehouse, job, now, businesses, business, logoImage, card, onCard, templates, onBuild, onCancelBuild, onName, onLogo, onSaveTemplate, onApplyTemplate, onDeleteTemplate, onHand, onClose }: {
  slotId: string; suiteLabel: string; warehouse: Partial<Record<string, number>>; job: PlanJob | null; now: number;
  businesses: string[]; business?: string; logoImage?: string; templates: SuiteTemplate[];
  card?: SuiteCard; onCard: (c: SuiteCard) => void;
  onBuild: (plan: PlanId) => void; onCancelBuild: () => void; onName: (b: string) => void; onLogo: (dataUrl: string) => void;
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
          ) : PLANS.map((p) => {
            const q = planQuote(slotId, p.id, warehouse);
            return (
              <button key={p.id} type="button" className={btn} style={dark} data-testid={`button-plan-${p.id}`} onClick={() => onBuild(p.id)}>
                {p.name} <span className="text-[#a8864f]">· ƒ{q.total.toLocaleString()} · {q.hours}H</span>
                <span className="block text-[10px] normal-case text-[#a8864f]">{p.blurb}</span>
              </button>
            );
          })}
          <button type="button" className={btn} style={dark} data-testid="button-suite-hand" onClick={onHand}>FINE-TUNE BY HAND</button>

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
