import { useEffect, useState } from "react";
import { suiteSlots, visitSuite, waitAtSuite, type HeldSuite } from "../data/shared-suites";
import { AsciiFrame } from "./AsciiFrame";

/**
 * The public side of a suite (user, Dec 18: "to get a hold of us they have to come to our door"): another player's
 * card at their door, with their logo, what they do, a phone number and how they take visitors. Leave a message or
 * book a free half hour; both go to the holder's own notifications and calendar.
 */
export function SuiteDoor({ suite, onClose, onDone, onIn }: { suite: HeldSuite; onClose: () => void; onDone: (msg: string, ok: boolean) => void; onIn: (line: string) => void }) {
  const amber = "#ffb347";
  const dark = { background: "#05060a", color: amber, border: "1px solid #6b5433" };
  const btn = "block w-full px-2 py-1.5 text-left text-[11px] tracking-[0.1em]";
  const card = suite.card ?? { about: "", phone: "", access: "open" as const };
  const [mode, setMode] = useState<"card" | "message" | "book">("card");
  const [text, setText] = useState("");
  const [slots, setSlots] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [deskLine, setDeskLine] = useState<string | null>(null);
  // waiting at the door: the front desk handles it (user, Dec 22)
  const wait = async () => {
    setBusy(true); setDeskLine("THE FRONT DESK IS COMING TO THE DOOR…");
    const r = await waitAtSuite(suite.slotId);
    setBusy(false);
    if (r.in) { onIn(r.by === "team" ? "FRONT DESK: YOU'RE ON THE TEAM · COME IN" : r.by === "appointment" ? "FRONT DESK: YOU'RE EXPECTED · COME IN" : "FRONT DESK: COME ON IN"); return; }
    if (r.error) { setDeskLine(r.error.toUpperCase()); return; }
    if (r.ringing) { setDeskLine(r.desk ? "FRONT DESK: ONE MOMENT, I'LL LET THEM KNOW YOU'RE HERE." : "THEY'VE BEEN TOLD YOU'RE AT THE DOOR · WAIT HERE"); return; }
    setDeskLine(r.desk ? "FRONT DESK: THEY'RE OUT RIGHT NOW. I'LL TAKE A MESSAGE." : "NOBODY ANSWERS · LEAVE A MESSAGE");
    setMode("message");
  };
  useEffect(() => { if (mode === "book" && slots === null) void suiteSlots(suite.slotId).then((s) => setSlots(s ?? [])); }, [mode, slots, suite.slotId]);
  const send = async (kind: "message" | "appointment", at?: string) => {
    setBusy(true);
    const r = await visitSuite(suite.slotId, kind, text, at);
    setBusy(false);
    onDone(r.ok ? (kind === "message" ? "MESSAGE LEFT AT THE FRONT DESK" : `VISIT BOOKED · ${new Date(at!).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" }).toUpperCase()}`) : (r.error ?? "THE DESK COULDN'T TAKE IT").toUpperCase(), r.ok);
  };
  const access = card.access === "invite" ? "BY INVITATION" : card.access === "appointment" ? "BY APPOINTMENT" : "OPEN TO VISITORS";
  return (
    <div className="pointer-events-auto absolute inset-x-0 top-14 z-30 mx-auto w-[min(460px,calc(100vw-16px))]" data-testid="panel-suite-door">
      <AsciiFrame title={`SUITE ${suite.slotId}`} onClose={onClose}>
        <div className="space-y-1.5 font-mono text-[#ffb347]">
          <div className="flex items-center gap-3">
            {suite.image ? <img src={suite.image} alt="" className="h-12 w-12 object-cover" /> : null}
            <div>
              <div className="text-sm tracking-[0.15em]">{(suite.name ?? "PRIVATE SUITE").toUpperCase()}</div>
              <div className="text-[10px] tracking-[0.2em] text-[#a8864f]">{access}</div>
            </div>
          </div>
          {card.about && <p className="text-[11px] leading-4 text-[#e8cfa0]">{card.about}</p>}
          {card.phone && <p className="text-[11px] text-[#e8cfa0]">PHONE · {card.phone} <span className="text-[#a8864f]">· FROM ANY PAYPHONE</span></p>}
          {deskLine && <p data-testid="text-door-desk" className="text-[11px] text-[#7fe9ff]">{deskLine}</p>}
          {mode === "card" && (
            <>
              <button type="button" disabled={busy} className={btn} style={dark} data-testid="button-door-wait" onClick={() => void wait()}>WAIT FOR THE FRONT DESK</button>
              <button type="button" className={btn} style={dark} data-testid="button-door-message" onClick={() => setMode("message")}>LEAVE A MESSAGE</button>
              {card.access !== "invite" && <button type="button" className={btn} style={dark} data-testid="button-door-book" onClick={() => setMode("book")}>BOOK A VISIT</button>}
            </>
          )}
          {(mode === "message" || mode === "book") && (
            <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, 500))} rows={3} placeholder={mode === "message" ? "YOUR MESSAGE" : "WHAT IT'S ABOUT (OPTIONAL)"} className="w-full p-2 text-[11px]" style={{ background: "#000", color: "#ffe2b0", border: "1px solid #6b5433" }} data-testid="input-door-text" />
          )}
          {mode === "message" && <button type="button" disabled={busy || !text.trim()} className={btn} style={dark} data-testid="button-door-send" onClick={() => void send("message")}>{busy ? "…" : "SEND TO THE FRONT DESK"}</button>}
          {mode === "book" && (slots === null ? <p className="text-[11px] text-[#a8864f]">CHECKING THE CALENDAR…</p> : slots.length ? (
            <div className="grid grid-cols-2 gap-1">
              {slots.map((s) => <button key={s} type="button" disabled={busy} className="px-2 py-1.5 text-[11px]" style={dark} onClick={() => void send("appointment", s)}>{new Date(s).toLocaleString([], { weekday: "short", hour: "numeric", minute: "2-digit" }).toUpperCase()}</button>)}
            </div>
          ) : <p className="text-[11px] text-[#a8864f]">NO FREE TIMES THIS WEEK. LEAVE A MESSAGE.</p>)}
          {mode !== "card" && <button type="button" className={btn} style={dark} onClick={() => setMode("card")}>BACK</button>}
        </div>
      </AsciiFrame>
    </div>
  );
}
