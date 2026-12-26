import { useEffect, useState } from "react";
import type { Hire } from "../data/hires";
import { hireOnShift } from "../data/hires";
import { staffLevel, tierOf } from "../data/training";
import { agentLevel, agentStatus, modelById, type HustleAgent } from "../data/hustle";
import { netSites, type NetSite } from "../data/net-sites";

/**
 * MY OFFICE: the owner's office app on a phone (user, Dec 21: "just for office org owners; all the commerce within the
 * office; an easy live and connected way to monitor workers via phone"). One panel: who is working (your NPC staff and
 * your company's real people in the tower now), the office's commerce (order from the shops, SECONDHAND, the front
 * desk) and a way back to the office.
 */
type LivePerson = { name: string; rank: number; me: boolean; online?: boolean; floor: string | null };

const box = { background: "#05060a", border: "1px solid #6b5433", borderRadius: 10 } as const;
const btn = "w-full rounded-lg px-3 py-2.5 text-left font-mono text-[11px] tracking-[0.18em] text-[#ffb347]";
const dark = { background: "#0b0c12", border: "1px solid #6b5433" } as const;

export function OfficeApp(props: {
  title: string;
  where: string | null;
  orgId: number | null;
  hires: Hire[];
  slotId: string | null;
  unread: number;
  /** your HUSTLE agents, watched like the rest of the staff */
  agents: HustleAgent[]; agentSlots: number; agentBusy: string | null; priceIndex: number;
  onHustle: () => void;
  onShop: (site: NetSite) => void;
  onDesk: () => void;
  onMessages: () => void;
  onGoToOffice: (() => void) | null;
  address: string | null;
  onContact: () => void;
  onMachine: (kind: "atm" | "vending" | "terminal") => void;
  /** other businesses' offices in the city: on the phone you go straight to their door, no walk (user, Dec 21) */
  visits: Array<{ slotId: string; name: string }>;
  onVisit: (slotId: string) => void;
  onClose: () => void;
}) {
  const [live, setLive] = useState<{ names: string[]; monitor?: boolean; people: LivePerson[] } | null>(null);
  const [denied, setDenied] = useState(false);
  const [copied, setCopied] = useState(false);
  const [shops, setShops] = useState(false);
  const [visit, setVisit] = useState(false);

  useEffect(() => {
    if (!props.orgId) return;
    let off = false;
    const pull = () => fetch(`/api/sim/world/org/${props.orgId}/live`, { credentials: "include" })
      .then((r) => { if (r.status === 403) { setDenied(true); return null; } return r.ok ? r.json() : null; })
      .then((j) => { if (!off && j) setLive(j); })
      .catch(() => {});
    pull();
    const t = window.setInterval(pull, 10_000); // live enough to watch, light on the server
    return () => { off = true; window.clearInterval(t); };
  }, [props.orgId]);

  const hour = new Date().getHours();
  const staff = props.hires.filter((h) => !props.slotId || h.slotId === props.slotId);
  // the monitor (user, Dec 22): each person's state at a glance, with when it changes
  const clock = (hh: number) => `${hh % 12 || 12} ${hh % 24 < 12 ? "AM" : "PM"}`;
  const nextFlip = (h: Hire) => { const on = hireOnShift(h, hour); for (let d = 1; d <= 24; d++) if (hireOnShift(h, (hour + d) % 24) !== on) return (hour + d) % 24; return hour; };
  const status = (h: Hire) => (h.trainingUntil && h.trainingUntil > Date.now() ? "AT NIGHT SCHOOL" : hireOnShift(h, hour) ? `ON SHIFT · TILL ${clock(nextFlip(h))}` : `OFF · BACK ${clock(nextFlip(h))}`);
  const onCount = staff.filter((h) => hireOnShift(h, hour) && !(h.trainingUntil && h.trainingUntil > Date.now())).length;
  const inTower = live?.people.filter((p) => (p.online || p.floor) && !p.me).length ?? 0;

  return (
    <div data-testid="panel-office-app" className="absolute inset-x-2 top-14 z-50 overflow-y-auto p-3 font-mono" style={{ ...box, maxHeight: "calc(100dvh - 140px)" }}>
      <div className="mb-2 flex items-center justify-between">
        <div>
          <div className="text-[13px] tracking-[0.25em] text-[#ffd28a]">MONITOR</div>
          <div className="text-[10px] tracking-[0.18em] text-[#a8864f]">{props.title}{props.where ? ` · ${props.where}` : ""}</div>
        </div>
        <button type="button" data-testid="button-office-close" onClick={props.onClose} className="rounded-lg px-3 py-1.5 text-[11px] text-[#ffb347]" style={dark}>✕</button>
      </div>

      {(props.where || staff.length > 0) && <div className="mb-1 mt-3 text-[10px] tracking-[0.3em] text-[#a8864f]">YOUR STAFF{staff.length ? ` · ${onCount}/${staff.length} ON` : ""}</div>}
      {props.where && staff.length === 0 && <div className="text-[11px] text-[#7d6a4a]">NOBODY HIRED YET</div>}
      {staff.map((h) => {
        const s = status(h);
        return (
          <div key={h.rosterId} className="flex items-center justify-between gap-2 border-b border-[#2a2216] py-1.5 text-[11px]">
            <span className="text-[#ffb347]">{h.name.toUpperCase()}<span className="text-[#7d6a4a]"> · {h.role} · LV {staffLevel(h)} · {tierOf(h.trained ?? 15)}</span></span>
            <span style={{ color: s.startsWith("ON SHIFT") ? "#5dff7a" : s.startsWith("OFF") ? "#7d6a4a" : "#5fd8e8" }}>{s}</span>
          </div>
        );
      })}

      {props.agents.length > 0 && (() => {
        const rows = props.agents.map((a, i) => ({ a, s: agentStatus(a, i, props.agentSlots, props.agentBusy, Date.now(), props.priceIndex) }));
        return (
          <div data-testid="monitor-agents">
            <div className="mb-1 mt-3 text-[10px] tracking-[0.3em] text-[#a8864f]">{`HUSTLE · YOUR AGENTS · ${rows.filter((r) => r.s.state !== "idle").length}/${rows.length} RUNNING`}</div>
            {rows.map(({ a, s }) => (
              <button key={a.id} type="button" onClick={props.onHustle} className="flex w-full items-center justify-between gap-2 border-b border-[#2a2216] py-1.5 text-left text-[11px]" style={{ background: "transparent", minHeight: 40 }}>
                <span className="text-[#ffb347]">{a.business.toUpperCase()}<span className="text-[#7d6a4a]"> · {modelById(a.model).name} · LV {agentLevel(a.hours)}</span></span>
                <span style={{ color: s.state === "working" ? "#5dff7a" : s.state === "task" ? "#5fd8e8" : "#7d6a4a", textAlign: "right" }}>{s.text}</span>
              </button>
            ))}
          </div>
        );
      })()}

      {props.orgId && (
        <>
          <div className="mb-1 mt-3 text-[10px] tracking-[0.3em] text-[#a8864f]">YOUR TEAM{live ? ` · ${inTower} IN THE TOWER` : ""}</div>
          {denied && <div className="text-[11px] text-[#7d6a4a]">NOT IN THIS COMPANY</div>}
          {!denied && !live && <div className="text-[11px] text-[#7d6a4a]">LOOKING…</div>}
          {live?.people.map((p, i) => (
            <div key={i} className="flex items-center justify-between gap-2 border-b border-[#2a2216] py-1.5 text-[11px]">
              <span className="text-[#ffb347]">{p.name}{p.me ? " (YOU)" : ""}<span className="text-[#7d6a4a]"> · {live.names[p.rank] ?? ""}</span></span>
              <span style={{ color: p.floor || p.online ? "#5dff7a" : "#7d6a4a" }}>{p.floor ? `FLOOR ${p.floor}` : p.online ? "IN THE TOWER" : "AWAY"}</span>
            </div>
          ))}
        </>
      )}

      <div className="mb-1 mt-3 text-[10px] tracking-[0.3em] text-[#a8864f]">FROM THE OFFICE</div>
      <div className="grid gap-1.5">
        <button type="button" data-testid="button-office-contact" className={btn} style={dark} onClick={props.onContact}>STATIC</button>
        <button type="button" data-testid="button-office-desk" className={btn} style={dark} onClick={props.onDesk}>FRONT DESK · PABLO PRIME AND MEMOS</button>
        <button type="button" data-testid="button-office-messages" className={btn} style={dark} onClick={props.onMessages}>MESSAGES{props.unread ? ` · ${props.unread} NEW` : ""}</button>
        <button type="button" data-testid="button-office-shops" className={btn} style={dark} onClick={() => setShops((v) => !v)}>ORDER FROM THE SHOPS {shops ? "▴" : "▾"}</button>
        {shops && netSites().map((site) => (
          <button key={site.address} type="button" className={`${btn} pl-6`} style={dark} onClick={() => props.onShop(site)}>{site.name}<span className="text-[#7d6a4a]"> · {site.address}</span></button>
        ))}
        <button type="button" data-testid="button-office-visit" className={btn} style={dark} onClick={() => setVisit((v) => !v)}>VISIT ANOTHER OFFICE {visit ? "▴" : "▾"}</button>
        {visit && props.visits.length === 0 && <div className="pl-6 text-[11px] text-[#7d6a4a]">NO OTHER OFFICES IN YOUR CITY YET</div>}
        {visit && props.visits.map((v) => (
          <button key={v.slotId} type="button" className={`${btn} pl-6`} style={dark} onClick={() => props.onVisit(v.slotId)}>{v.name}<span className="text-[#7d6a4a]"> · SUITE {v.slotId}</span></button>
        ))}
        {props.address && <button type="button" data-testid="button-office-address" className={btn} style={dark} onClick={() => { const a = props.address!; const nav = navigator as Navigator & { share?: (d: { url: string; title: string }) => Promise<void> }; if (nav.share) nav.share({ url: a, title: props.title }).catch(() => {}); else navigator.clipboard?.writeText(a).then(() => setCopied(true)).catch(() => {}); }}>{copied ? "ADDRESS COPIED" : "SHARE MY ADDRESS"}<span className="text-[#7d6a4a]"> · OPENS AT YOUR DOOR</span></button>}
        <div className="text-[#7d6a4a] text-[11px] mt-2">MACHINES · USE ONE WHEN YOU'RE AT IT, OR MARK THE NEAREST</div>
        {(["terminal", "atm", "vending"] as const).map((k) => <button key={k} type="button" data-testid={`button-office-${k}`} className={btn} style={dark} onClick={() => props.onMachine(k)}>{k === "atm" ? "CASH MACHINE" : k === "vending" ? "VEND KING" : "TERMINAL"}</button>)}
        {props.onGoToOffice && <button type="button" data-testid="button-office-go" className={btn} style={dark} onClick={props.onGoToOffice}>MARK THE WAY TO MY OFFICE</button>}
      </div>
    </div>
  );
}

export default OfficeApp;
