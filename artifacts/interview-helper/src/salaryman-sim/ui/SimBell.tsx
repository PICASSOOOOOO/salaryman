import { useState , useEffect} from "react";
import type { Errand } from "../data/errands";
import { AsciiFrame } from "./AsciiFrame";
import { brandOf } from "../data/brands";
import { useCoarsePointer } from "./SimControls";

const amber = "#ffb347";
const bell = <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" /><path d="M10 20a2 2 0 0 0 4 0" /></svg>;
const ago = (t: number) => { const m = Math.max(0, Math.round((Date.now() - t) / 60000)); return m < 1 ? "JUST NOW" : m < 60 ? `${m} MIN AGO` : m < 1440 ? `${Math.round(m / 60)} H AGO` : `${Math.round(m / 1440)} D AGO`; };

/**
 * The sim's bell: work done for you by the tower's shops (what you asked for in the widgets, run by the same people).
 * Open one to read the story, watch the crew at work, or set a waypoint and walk over.
 */
export function SimBell({ errands, onRead, onWatch, onWaypoint, openSignal = 0 }: { errands: readonly Errand[]; onRead: (id: number) => void; onWatch: (e: Errand) => void; onWaypoint: (e: Errand) => void; openSignal?: number }) {
  const [open, setOpen] = useState(false);
  useEffect(() => { if (openSignal) setOpen(true); }, [openSignal]);
  const phone = useCoarsePointer();
  const [pick, setPick] = useState<Errand | null>(null);
  const unread = errands.filter((e) => !e.read).length;
  const btn = { background: "#05060a", color: amber, border: "1px solid #6b5433" } as const;
  return (
    <>
      <button type="button" data-testid="button-sim-bell" aria-label="Notifications" onClick={() => { setOpen((v) => !v); setPick(null); }}
        className={`absolute top-3 z-20 grid place-items-center sm:top-5 ${phone ? "h-9 w-9" : "h-11 w-11"}`} style={{ right: phone ? 56 : "calc(12px + 52px)", background: "#000", color: amber, border: `1px solid ${amber}` }}>
        {bell}
        {unread > 0 && <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full px-1 font-mono text-[10px]" style={{ background: "#ff3df2", color: "#000" }}>{unread}</span>}
      </button>
      {open && (
        <AsciiFrame modal title={pick ? brandOf(pick.shop).name : "WORK DONE FOR YOU"} onClose={() => setOpen(false)} testId="panel-sim-bell" className="absolute z-30 max-h-[70vh] w-[min(340px,calc(100vw-24px))] overflow-y-auto text-left" style={{ right: 12, top: 62 }}>
          <div className="space-y-2 font-mono text-xs">
            {!pick && errands.length === 0 && <div className="leading-5 text-[#a8864f]">NOTHING YET. WHEN YOU ASK SALARYMAN TO DO SOMETHING, THE SHOP THAT DOES IT SHOWS UP HERE.</div>}
            {!pick && errands.map((e) => (
              <button key={e.id} type="button" data-testid={`errand-${e.id}`} className="block w-full px-2 py-2 text-left" style={{ ...btn, borderColor: e.read ? "#3a2c18" : amber }} onClick={() => { setPick(e); onRead(e.id); }}>
                <div className="flex justify-between gap-2"><span className="truncate tracking-[0.12em]">{e.title.toUpperCase()}</span>{e.live && <span style={{ color: "#82db93" }}>LIVE</span>}</div>
                <div className="mt-0.5 text-[10px] tracking-[0.15em] text-[#a8864f]">{brandOf(e.shop).name} · {ago(e.at)}</div>
              </button>
            ))}
            {pick && (
              <div className="space-y-2 leading-5">
                <div className="tracking-[0.12em]">{pick.title.toUpperCase()}</div>
                {pick.story.map((line, i) => <p key={i} className="text-[#e8cfa0]">{line}</p>)}
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button type="button" data-testid="button-errand-watch" className="px-2 py-2 tracking-[0.15em]" style={btn} onClick={() => { onWatch(pick); setOpen(false); }}>WATCH THEM</button>
                  <button type="button" data-testid="button-errand-waypoint" className="px-2 py-2 tracking-[0.15em]" style={btn} onClick={() => { onWaypoint(pick); setOpen(false); }}>WAYPOINT</button>
                </div>
                <button type="button" className="px-2 py-1 text-[10px] tracking-[0.2em] text-[#a8864f]" style={btn} onClick={() => setPick(null)}>← ALL</button>
              </div>
            )}
          </div>
        </AsciiFrame>
      )}
    </>
  );
}
