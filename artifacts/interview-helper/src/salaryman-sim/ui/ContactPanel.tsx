import type { Errand } from "../data/errands";
import type { Deal } from "../data/deals";
import { owes, type Bill } from "../data/bills";

/**
 * [BOTH] Everyone trying to reach you, in one place (user, Dec 21: "a new interactive system and menu for anyone who is
 * trying to communicate with us in any way"). Named COMMS like the app's own, with the app's names inside (user, Dec 21).
 * Nothing here is a second inbox: each row is read from where it already lives (the door bell, the app's notifications
 * the bell turns into errands, the city's deals, nearby talk) and its button acts there.
 */
export type ContactRing = { name: string; at: number; answered?: "in" | "no" };
export function ContactPanel(props: {
  ringing: { name: string } | null;
  rings: readonly ContactRing[];
  onAnswer: (ok: boolean) => void;
  errands: readonly Errand[];
  onRead: (id: number) => void;
  onOpenBell: () => void;
  deals: readonly Deal[];
  onDeals: () => void;
  talk: ReadonlyArray<{ name: string; text: string }>;
  onReply: () => void;
  /** bills on your front desk, your own suite to check them against, and what one costs at today's prices */
  bills: readonly Bill[];
  mySuite?: string;
  price: (n: number) => number;
  onBill: (id: string, pay: boolean) => void;
  onClose: () => void;
}) {
  const dark = { background: "#0b0906", border: "1px solid #3a2c18" } as const;
  const btn = "block w-full rounded px-3 py-2 text-left text-[12px] tracking-[0.15em] text-[#ffb347] mt-1.5";
  const head = "mb-1 mt-3 text-[10px] tracking-[0.3em] text-[#a8864f]";
  const ago = (t: number) => { const m = Math.max(0, Math.round((Date.now() - t) / 60_000)); return m < 1 ? "JUST NOW" : m < 60 ? `${m} MIN AGO` : `${Math.round(m / 60)} H AGO`; };
  // the app's notifications that are people reaching you: door messages and bookings, calls, DMs, memos
  const isCall = (e: Errand) => /Phone/i.test(e.shop) || /call|voicemail|sms|text/i.test(e.title);
  const people = props.errands.filter((e) => /Meeting Room|Phone|Public Lockers/i.test(e.shop) || /memo|visit|message|call|dm/i.test(e.title)).slice(0, 16);
  const calls = people.filter(isCall);
  const notes = people.filter((e) => !isCall(e));
  const offers = props.deals.filter((d) => !d.mine && d.status === "offered");
  const unread = people.filter((e) => !e.read).length + offers.length + props.bills.length + (props.ringing ? 1 : 0);
  return (
    <div data-testid="panel-comms" className="absolute inset-x-2 top-14 z-50 mx-auto max-w-md overflow-y-auto rounded-xl p-4 font-mono text-[#ffb347]" style={{ background: "#050403", border: "1px solid #6b4f24", maxHeight: "calc(100dvh - 140px)" }}>
      <div className="flex items-start justify-between">
        <div>
          <div className="text-[15px] tracking-[0.35em]">STATIC</div>
          <div className="text-[10px] tracking-[0.25em] text-[#7d6a4a]">{unread ? `${unread} WAITING ON YOU` : "NOBODY WAITING"}</div>
        </div>
        <button type="button" data-testid="button-comms-close" onClick={props.onClose} className="rounded-lg px-3 py-1.5 text-[11px]" style={dark}>✕</button>
      </div>

      <div className={head}>AT THE DOOR</div>
      {props.ringing && (
        <div className="rounded px-3 py-2 text-[12px]" style={{ ...dark, borderColor: "#ffb347" }}>
          <div>DING · {props.ringing.name.toUpperCase()} WANTS TO COME IN</div>
          <div className="mt-1.5 flex gap-2">
            <button type="button" data-testid="button-contact-letin" className="flex-1 rounded px-2 py-1.5" style={dark} onClick={() => props.onAnswer(true)}>LET IN</button>
            <button type="button" data-testid="button-contact-notnow" className="flex-1 rounded px-2 py-1.5" style={dark} onClick={() => props.onAnswer(false)}>NOT NOW</button>
          </div>
        </div>
      )}
      {props.rings.filter((r) => r.answered).slice(0, 5).map((r, i) => <div key={i} className="text-[11px] text-[#a8864f]">{r.name.toUpperCase()} · {r.answered === "in" ? "LET IN" : "NOT NOW"} · {ago(r.at)}</div>)}
      {!props.ringing && !props.rings.some((r) => r.answered) && <div className="text-[11px] text-[#7d6a4a]">NOBODY HAS RUNG</div>}

      <div className={head}>NOTIFICATIONS · DM · BOOKINGS · MEMOS</div>
      {notes.length === 0 && <div className="text-[11px] text-[#7d6a4a]">NOTHING NEW</div>}
      {notes.map((e) => (
        <button key={e.id} type="button" className={btn} style={{ ...dark, borderColor: e.read ? "#3a2c18" : "#ffb347" }} onClick={() => { props.onRead(e.id); props.onOpenBell(); }}>
          {e.title.toUpperCase()}<span className="text-[#7d6a4a]"> · {ago(e.at)}</span>
        </button>
      ))}

      <div className={head}>CALLL HOME · CALLS · SMS · PAYPHONE</div>
      {calls.length === 0 && <div className="text-[11px] text-[#7d6a4a]">NO CALLS</div>}
      {calls.map((e) => (
        <button key={e.id} type="button" className={btn} style={{ ...dark, borderColor: e.read ? "#3a2c18" : "#ffb347" }} onClick={() => { props.onRead(e.id); props.onOpenBell(); }}>
          {e.title.toUpperCase()}<span className="text-[#7d6a4a]"> · {ago(e.at)}</span>
        </button>
      ))}

      <div className={head}>{`BILLS${props.mySuite ? ` · YOU ARE SUITE ${props.mySuite}` : ""}`}</div>
      {props.bills.length === 0 && <div className="text-[11px] text-[#7d6a4a]">NONE ON YOUR DESK</div>}
      {props.bills.map((b) => (
        <div key={b.id} data-testid="contact-bill" className="mt-1.5 rounded px-3 py-2 text-[12px]" style={{ ...dark, borderColor: b.flagged ? "#ff6a4a" : "#ffb347" }}>
          <div className="flex justify-between gap-2"><span>{b.from}</span><span>ƒ{props.price(owes(b)).toLocaleString()}</span></div>
          <div className="text-[11px] text-[#a8864f]">{`${b.what} · SUITE ${b.suite}`}</div>
          <div className="text-[11px] text-[#a8864f]">{`${b.how}${b.refused ? " · SECOND NOTICE, LATE FEE ADDED" : ""}`}</div>
          {b.flagged && <div className="text-[11px] text-[#ff6a4a]">YOUR FRONT DESK SAYS SOMETHING IS OFF</div>}
          <div className="mt-1.5 flex gap-2">
            <button type="button" data-testid="button-bill-pay" className="flex-1 rounded px-2 py-2" style={dark} onClick={() => props.onBill(b.id, true)}>PAY</button>
            <button type="button" data-testid="button-bill-refuse" className="flex-1 rounded px-2 py-2" style={dark} onClick={() => props.onBill(b.id, false)}>IT'S A FAKE</button>
          </div>
        </div>
      ))}

      <div className={head}>DEALS</div>
      {offers.length === 0 && <div className="text-[11px] text-[#7d6a4a]">NO OFFERS</div>}
      {offers.map((d) => (
        <button key={d.id} type="button" className={btn} style={{ ...dark, borderColor: "#ffb347" }} onClick={props.onDeals}>
          {d.from.toUpperCase()} · {d.kind === "loan" ? "A LOAN" : "AN INVESTMENT"} · ƒ{d.amount.toLocaleString()}
        </button>
      ))}

      <div className={head}>NEARBY</div>
      {props.talk.length === 0 && <div className="text-[11px] text-[#7d6a4a]">NOBODY NEARBY HAS SAID ANYTHING</div>}
      {props.talk.slice(-6).map((l, i) => <div key={i} className="text-[11px]"><span className="text-[#5fe8ff]">{l.name.toUpperCase()}</span> {l.text}</div>)}
      <button type="button" data-testid="button-contact-reply" className={btn} style={dark} onClick={props.onReply}>SAY SOMETHING NEARBY</button>
    </div>
  );
}
