import { eventNow, nextEvent } from "../data/events";
import { hauled, rankOf } from "../data/haul-rank";
import { hoursToday, BULB_DEBT, CREW_RATE, LEAK_DEBT, PAINT_DEBT, HAUL_DEBT, LIFT_DEBT, FUSE_DEBT, SENTENCE_FROM_OFFENSE, loadDetail, onDetail, sentenceLeft } from "../data/labor";
import { loadRecord } from "../data/pickpocket";
import { keyFor, keyName } from "../data/keymap";
import { useEffect, useState } from "react";
import type { SimSettings, PaintLevel } from "../settings";
import { Icon, StatusBoard, type Status } from "./TerminalLink";
import { BusinessPanel } from "./BusinessPanel";
import { AsciiFrame } from "./AsciiFrame";
import { KeyboardMap } from "./KeyboardMap";
import { STAT_LABEL, type StatKey } from "../data/stats";
import type { Place } from "../data/places";
import { BUSINESS_INDUSTRY_GROUPS } from "../../lib/business-industries";
import { PARTNER_INCOME, STANDING_FACTIONS, labelOf } from "../data/standing";
import { late, type Deal } from "../data/deals";
import { clue, missingList, statusOf } from "../data/missing";
import { feudsNow, towerNews } from "../data/feuds";
import { deedNews, loadDeeds } from "../data/deeds";
import { careAt } from "../data/upkeep";
import { pabloHold } from "../data/decay";
import { dayOf } from "../data/pablo-corp";

type Props = {
  status: Status;
  settings: SimSettings;
  onChange: (next: SimSettings) => void;
  onResume: () => void;
  /** Show or hide the tower map (also the M key). */
  onMap: () => void;
  /** SUITE SETTINGS: opens only while you stand inside your suite */
  onSuite?: () => void;
  mapOpen: boolean;
  /** The suite the player rents or owns, if any. */
  property?: { label: string; rentPerDay: number } | null;
  onInventory?: () => void;
  onBody?: () => void;
  stats?: Partial<Record<StatKey, number>>;
  level?: { level: number; into: number; need: number };
};

const amber = "#ffb347";

const NEWS_SEEN = "salaryman.sim.newsSeen";
/** Newest thing in TOWER NEWS (latest incident and latest deed), to mark NEW until read. */
function newsStamp(): string {
  const today = dayOf(Date.now()), inc = towerNews(feudsNow(new Date(), dayOf), today)[0];
  const deed = deedNews(loadDeeds())[0];
  const mis = missingList(Date.now(), 1)[0];
  return `${mis?.id ?? ""}${inc ? inc.day * 24 + inc.hour : 0}|${deed ? deed.at : 0}`;
}
const newsSeen = () => { try { return localStorage.getItem(NEWS_SEEN) ?? "0|0"; } catch { return "0|0"; } };
const markNewsSeen = () => { try { localStorage.setItem(NEWS_SEEN, newsStamp()); } catch { /* private */ } };

type View = "main" | "settings" | "skills" | "wardrobe" | "places" | "standing" | "report" | "deals" | "money" | "record" | "news";

/** TERMINAL LINK: the sim's own menu. Settings, with a sub-group for each kind, and the business view live here and nowhere else on the site. */
export function SimMenu({ status, settings, onChange, onResume, onMap, onSuite, mapOpen, property, onInventory, onBody, stats = {}, level, skills, onSpendStat, onSpendFolder, places, here, onSavePlace, onGoPlace, onDeletePlace, onUnstick, standing, stakes, influence, report, onReport, deals, dealPeople, dealOffers, onOffer, onDeal, initialView, moneyExtra, onChat, onMic, micOn, onMarket, marketNote, onFog, fogOn, onCompany, onOffice, onContact, contactNote, onCourt, onQuests, questNote, courtNote, onRadio, radioNote }: Props & { /** the office radio, from anywhere in your office */ onRadio?: () => void; radioNote?: string; onCourt?: () => void; /** quests and your party */ onQuests?: () => void; questNote?: string; courtNote?: string; onOffice?: () => void; onContact?: () => void; contactNote?: string; onCompany?: () => void; onFog?: () => void; fogOn?: boolean; onMarket?: () => void; marketNote?: string; onChat?: () => void; onMic?: () => void; micOn?: boolean; initialView?: View; moneyExtra?: import("react").ReactNode; influence?: { score: number; tier: string; next: number | null; parts: Array<{ label: string; points: number }> }; deals?: Deal[]; dealPeople?: Array<{ id: string; name: string }>; dealOffers?: string[]; onOffer?: (to: string, which: number) => void; onDeal?: (id: number, step: "accept" | "decline" | "cancel" | "repay" | "claim") => void; standing?: Record<string, number>; stakes?: Record<string, number>; report?: { realMoney: { fiat: number; usd: number; buyers: number }; devTokensInTower: number; players: number; took: { earned: number; house: number; devTokens: number } } | null; onReport?: () => void; skills?: { points: number; folders: Record<string, number> }; onSpendStat?: (k: StatKey) => void; onSpendFolder?: (label: string) => void; places?: Place[]; here?: string; onSavePlace?: (name: string) => void; onGoPlace?: (p: Place) => void; onDeletePlace?: (id: string) => void; onUnstick?: () => void }) {
  const [view, setView] = useState<View>(initialView ?? "main");
  // asks the server once; only the owner's account gets a report back, so only the owner sees MONEY REPORT
  useEffect(() => { onReport?.(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const org = (status.org ?? "").trim();
  const hasPablo = /picasso|pablo/i.test(org);
  const btn = "flex min-h-10 items-center justify-start gap-2 border border-[#6b5433] px-3 font-mono text-xs tracking-[0.18em]";
  const dark = { background: "#05060a", color: amber } as const;
  const seg = (on: boolean) => ({ background: on ? "#3a2a10" : "#05060a", color: on ? "#fff0c6" : amber, borderColor: on ? "#fff0c6" : "#6b5433" });
  return (
    <div data-testid="panel-sim-menu" className="absolute inset-0 z-30" style={{ color: amber }} onClick={onResume}>
      {/* drops down under the terminal button like the fiat board; everything left-justified */}
      <AsciiFrame modal title="TERMINAL LINK" className="absolute space-y-2 overflow-y-auto text-left" style={{ top: 62, right: 12, width: "min(340px, calc(100vw - 24px))", maxHeight: "calc(100dvh - 80px)" }}>
        <div onClick={(e) => e.stopPropagation()} className="space-y-2">
        <div className="flex items-center justify-start gap-2 font-mono" aria-label="Terminal link">
          <span className="flex items-center gap-2">{Icon.link}</span>
          {view !== "main" && <button type="button" data-testid="button-menu-back" aria-label="Back" className="h-9 w-9 border border-[#6b5433] text-lg" style={dark} onClick={() => setView("main")}>←</button>}
        </div>

        {view === "deals" && deals && (
          <div className="space-y-2 font-mono text-xs" data-testid="panel-deals">
            <div className="text-[10px] tracking-[0.3em] text-[#a8864f]">DEALS · LEND TO OR INVEST IN PLAYERS ON THIS FLOOR</div>
            {(dealPeople ?? []).length === 0 && <div className="text-[#a8864f]">NOBODY ELSE IS ON THIS FLOOR RIGHT NOW.</div>}
            {(dealPeople ?? []).slice(0, 6).map((p) => (
              <div key={p.id} className="border border-[#2a2218] px-2 py-1" style={{ background: "#05060a" }}>
                <div className="text-[#00e5ff]">{p.name}</div>
                {(dealOffers ?? []).map((label, i) => (
                  <button key={i} type="button" className="mt-1 block w-full px-2 py-1 text-left" style={dark} onClick={() => onOffer?.(p.id, i)}>{label}</button>
                ))}
              </div>
            ))}
            {deals.length > 0 && <div className="pt-1 text-[10px] tracking-[0.3em] text-[#00e5ff]">YOUR DEALS</div>}
            {deals.map((d) => {
              const now = Date.now();
              const who = d.mine ? `TO ${d.to}` : `FROM ${d.from}`;
              const state = d.status === "family" ? (d.mine ? "SOLD TO THE FAMILY" : "THE FAMILY HOLDS IT") + (late(d, now) ? " · LATE" : "") : d.status === "family-paid" ? "PAID TO THE FAMILY" : late(d, now) ? "LATE" : d.status.toUpperCase();
              return (
                <div key={d.id} className="border border-[#2a2218] px-2 py-1" style={{ background: "#05060a" }}>
                  <div className="flex justify-between"><span>{d.kind === "loan" ? "LOAN" : "INVESTMENT"} {who}</span><span style={{ color: state === "LATE" ? "#ff5a5a" : "#ffb347" }}>{state}</span></div>
                  <div className="text-[10px] text-[#a8864f]">ƒ{d.amount.toLocaleString()} · ƒ{d.owe.toLocaleString()} BACK BY {new Date(d.due).toLocaleDateString()} · PAID ƒ{d.repaid.toLocaleString()}</div>
                  <div className="mt-1 flex gap-1">
                    {!d.mine && d.status === "offered" && <><button type="button" className="flex-1 px-2 py-2" style={{ ...dark, minHeight: 40 }} onClick={() => onDeal?.(d.id, "accept")}>ACCEPT</button><button type="button" className="flex-1 px-2 py-2" style={{ ...dark, minHeight: 40 }} onClick={() => onDeal?.(d.id, "decline")}>DECLINE</button></>}
                    {d.mine && d.status === "offered" && <button type="button" className="flex-1 px-2 py-2" style={{ ...dark, minHeight: 40 }} onClick={() => onDeal?.(d.id, "cancel")}>CANCEL</button>}
                    {!d.mine && (d.status === "accepted" || d.status === "family") && <button type="button" className="flex-1 px-2 py-2" style={{ ...dark, minHeight: 40 }} onClick={() => onDeal?.(d.id, "repay")}>{d.status === "family" ? "PAY THE FAMILY ƒ" : "PAY BACK ƒ"}{(d.owe - d.repaid).toLocaleString()}</button>}
                    {d.mine && d.claimable > 0 && <button type="button" className="flex-1 px-2 py-2" style={{ ...dark, minHeight: 40 }} onClick={() => onDeal?.(d.id, "claim")}>COLLECT ƒ{d.claimable.toLocaleString()}</button>}
                  </div>
                </div>
              );
            })}
            <button type="button" className={btn} style={dark} onClick={() => setView("main")}>BACK</button>
          </div>
        )}
        {view === "report" && report && (
          <div className="space-y-1 font-mono text-xs" data-testid="panel-report">
            <div className="text-[10px] tracking-[0.3em] text-[#a8864f]">MONEY REPORT · OURS AND REAL MONEY</div>
            <div className="text-[#00e5ff] tracking-[0.2em]">REAL MONEY IN (DEV TOKENS)</div>
            <div className="flex justify-between"><span>BOUGHT</span><span>${report.realMoney.usd.toFixed(2)} · ƒ{report.realMoney.fiat.toLocaleString()}</span></div>
            <div className="flex justify-between"><span>BUYERS</span><span>{report.realMoney.buyers}</span></div>
            <div className="flex justify-between"><span>BROUGHT INTO THE TOWER</span><span>ƒ{report.devTokensInTower.toLocaleString()}</span></div>
            <div className="pt-1 text-[#00e5ff] tracking-[0.2em]">WHAT PLAYERS TOOK IN · {report.players} SAVES</div>
            <div className="flex justify-between"><span>EARNED IN THE TOWER</span><span>ƒ{Math.round(report.took.earned).toLocaleString()}</span></div>
            <div className="flex justify-between"><span>HOUSE (OURS)</span><span>ƒ{Math.round(report.took.house).toLocaleString()}</span></div>
            <div className="flex justify-between"><span>DEV TOKENS (REAL)</span><span>ƒ{Math.round(report.took.devTokens).toLocaleString()}</span></div>
            <button type="button" className={btn} style={dark} onClick={() => setView("main")}>BACK</button>
          </div>
        )}
        {view === "standing" && standing && (
          <div className="space-y-2 font-mono text-xs" data-testid="panel-standing">
            {influence && (
              <div className="border border-[#2a2218] px-2 py-1" style={{ background: "#05060a" }} data-testid="panel-influence">
                <div className="flex justify-between text-[11px] tracking-[0.2em] text-[#e8cfa0]"><span>YOUR HOUSE · {influence.tier}</span><span>{influence.score}{influence.next ? ` / ${influence.next}` : ""}</span></div>
                <div className="mt-0.5 flex flex-wrap gap-x-3 text-[10px] tracking-[0.15em] text-[#a8864f]">{influence.parts.map((p) => <span key={p.label} style={{ color: p.points < 0 ? "#ff6a5a" : undefined }}>{p.label} {p.points > 0 ? "+" : ""}{p.points}</span>)}</div>
              </div>
            )}
            <div className="text-[10px] tracking-[0.3em] text-[#a8864f]">STANDING · PARTNERS AND COMPETITORS</div>
            {STANDING_FACTIONS.map((f) => {
              const n = standing[f.id] ?? 0;
              const tag = labelOf(n);
              const col = tag === "PARTNERS" ? "#82db93" : tag === "ASSOCIATES" ? "#a8e08a" : tag === "COLLEAGUES" ? "#d0e08a" : tag === "NEUTRAL" ? "#ffb347" : tag === "COMPETITORS" ? "#ff9a5a" : tag === "ACTIVE COMPETITORS" ? "#ff6a4a" : "#ff2a2a";
              return (
                <div key={f.id} className="border border-[#2a2218] px-2 py-1" style={{ background: "#05060a" }}>
                  <div className="flex justify-between"><span>{f.name}</span><span style={{ color: col }}>{tag} · {n > 0 ? "+" : ""}{n}</span></div>
                  <div className="text-[10px] text-[#a8864f]">{f.who.toUpperCase()}</div>
                  {tag === "PARTNERS" && <div className="text-[10px] text-[#82db93]">PARTNERS · +ƒ{PARTNER_INCOME[f.id].perHour}/HOUR · {PARTNER_INCOME[f.id].from}</div>}
                  {tag === "VIOLENT COMPETITORS" && <div className="text-[10px] text-[#ff2a2a]">AT WAR</div>}
                </div>
              );
            })}
            {stakes && Object.keys(stakes).length > 0 && (
              <div className="border border-[#2a2218] px-2 py-1" style={{ background: "#05060a" }} data-testid="panel-stakes">
                <div className="text-[10px] tracking-[0.3em] text-[#00e5ff]">YOUR STAKES · PAID HOURLY</div>
                {Object.entries(stakes).map(([shop, v]) => (
                  <div key={shop} className="flex justify-between"><span>{shop.toUpperCase()}</span><span>ƒ{v.toLocaleString()} · +ƒ{Math.round(v * 0.002)}/H</span></div>
                ))}
              </div>
            )}
            <button type="button" className={btn} style={dark} onClick={() => setView("main")}>BACK</button>
          </div>
        )}
        {view === "news" && (() => {
          // what the tower is talking about: the NPC feuds of the last three days, the same for everyone
          const today = dayOf(Date.now()), items = towerNews(feudsNow(new Date(), dayOf), today), aboutYou = deedNews(loadDeeds());
          const when = (d: number, h: number) => `${today - d === 0 ? "TODAY" : today - d === 1 ? "YESTERDAY" : `${today - d} DAYS AGO`} · ${((h + 11) % 12) + 1} ${h < 12 ? "AM" : "PM"}`;
          const tint: Record<string, string> = { killed: "#ff6b6b", wrecked: "#ff8a6b", beat: "#ffb36b", robbed: "#e8c46b" };
          return (
            <div data-testid="panel-news" className="space-y-2">
              {(() => { const h = pabloHold(careAt(today, hoursToday(today))); return <div className="flex justify-between font-mono text-xs tracking-[0.15em]"><span className="text-[#a8864f]">PABLO'S HOLD</span><span style={{ color: h === "STRONG" ? "#82db93" : h === "FADING" ? "#e8c46b" : "#ff6b6b" }}>{h}</span></div>; })()}
              {(() => { const now = Date.now(), e = eventNow(now), n = e ? null : nextEvent(now); const at = (t: number) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }); return e ? <div className="font-mono text-xs tracking-[0.12em]" style={{ color: "#82db93" }}>NOW · {e.title} · UNTIL {at(e.end)}</div> : n ? <div className="font-mono text-xs tracking-[0.12em] text-[#a8864f]">NEXT · {n.title} · {at(n.start)}</div> : null; })()}
              {(() => { const now = Date.now(), list = missingList(now); return list.length === 0 ? null : (
                <div data-testid="news-missing">
                  <div className="font-mono text-[10px] tracking-[0.2em]" style={{ color: "#7fd4ff" }}>MISSING PERSONS</div>
                  {list.map((c) => { const s = statusOf(c, now); return (
                    <div key={c.id} className="border-b border-[#3a2e1c] py-1 text-xs leading-snug">
                      <span style={{ color: s === "missing" ? "#ffd27a" : s === "never" ? "#ff6b6b" : "#82db93" }}>{c.person.name.toUpperCase()}</span>{` · ${c.person.unitName.toUpperCase()}`}
                      <div style={{ color: "#a8864f" }}>{clue(c, now)}</div>
                    </div>); })}
                </div>); })()}
              {aboutYou.length > 0 && <div className="font-mono text-[10px] tracking-[0.2em] text-[#ff8a6b]">ABOUT YOU</div>}
              {aboutYou.map((a, k) => (
                <div key={`y${k}`} className="border-b border-[#3a2e1c] pb-1.5 text-xs leading-snug">{a.story}</div>
              ))}
              {items.length === 0 && <div className="font-mono text-xs tracking-[0.15em] text-[#a8864f]">QUIET FEW DAYS. NOTHING WORTH TALKING ABOUT.</div>}
              {items.map((i, k) => (
                <div key={k} className="border-b border-[#3a2e1c] pb-1.5">
                  <div className="font-mono text-[10px] tracking-[0.2em]" style={{ color: tint[i.kind] ?? "#a8864f" }}>{i.kind.toUpperCase()} · {when(i.day, i.hour)}</div>
                  <div className="text-xs leading-snug">{i.story}</div>
                </div>
              ))}
              <button type="button" className={btn} style={dark} onClick={() => setView("main")}>BACK</button>
            </div>
          );
        })()}
        {view === "record" && (() => {
          // your permanent record and any sentence on it (user, Dec 16: "jail is forced labor on the building, not a cell")
          const d = loadDetail(), rec = loadRecord(), left = sentenceLeft(d), working = onDetail(d, Date.now());
          const row = (a: string, b: string, c?: string) => <div className="flex justify-between font-mono text-xs tracking-[0.15em]"><span className="text-[#a8864f]">{a}</span><span style={c ? { color: c } : undefined}>{b}</span></div>;
          return (
            <div data-testid="panel-record" className="space-y-2">
              {row("OFFENSES ON FILE", String(rec.offenses), rec.offenses > 0 ? "#ff8a6b" : undefined)}
              {row("TALKED YOUR WAY OUT", String(rec.talkedOut))}
              {row("SENTENCE LEFT", left > 0 ? `ƒ${left.toLocaleString()}` : "NONE", left > 0 ? "#ff8a6b" : "#82db93")}
              {row("ON A WORK DETAIL", working ? "YES" : "NO")}
              {d && row("WORKED OFF SO FAR", `ƒ${Math.round(d.paid).toLocaleString()}`)}
              {row("HAULING RANK", `${rankOf(hauled()).name} · ${hauled()} CRATES${rankOf(hauled()).bonus ? ` · +${Math.round(rankOf(hauled()).bonus * 100)}% PAY` : ""}`)}
              {left > 0 && row("ELEVATOR PASS", "HELD BY SECURITY · STAIRS OPEN", "#ff8a6b")}
              <div className="pt-1 text-[10px] leading-relaxed tracking-[0.15em] text-[#a8864f]">
                {left > 0 || working
                  ? `WORK IT OFF ON THE CREWS: EVERY PIECE OF TRASH BINNED ƒ${CREW_RATE}, EVERY DEAD HALL LAMP FIXED ƒ${BULB_DEBT}, EVERY LEAKING PIPE SEALED ƒ${LEAK_DEBT}, EVERY TAGGED WALL PAINTED ƒ${PAINT_DEBT}, EVERY B1 CRATE CARRIED UP TO ITS SHOP ƒ${HAUL_DEBT}, EVERY ELEVATOR PANEL RESET ƒ${LIFT_DEBT}, EVERY BLOWN FUSE REPLACED ƒ${FUSE_DEBT}. A SENTENCE IS PAID FIRST, THEN BANCO OMBRA DEBT.`
                  : rec.offenses >= SENTENCE_FROM_OFFENSE - 1
                    ? "ONE MORE OFFENSE AND SECURITY STOPS FINING: THE FINE BECOMES A SENTENCE ON THE CREWS."
                    : "A CLEAN RECORD KEEPS THE COLLECTORS AND THE FAMILY AWAY."}
              </div>
              <button type="button" className={btn} style={dark} onClick={() => setView("main")}>BACK</button>
            </div>
          );
        })()}
        {view === "money" && (
          <div data-testid="panel-money" className="space-y-2">
            <StatusBoard s={status} />
            {moneyExtra}
          </div>
        )}
        {view === "main" && (
          <>
            <Portfolio org={org} job={status.job} hasPablo={hasPablo} property={property ?? null} />
            <div className="grid gap-1.5 pt-1">
              <button type="button" data-testid="button-menu-resume" className={btn} style={dark} onClick={onResume}>{Icon.play}<span>BACK TO WORK</span></button>
              <button type="button" data-testid="button-menu-money" className={btn} style={dark} onClick={() => setView("money")}>{Icon.coin}<span>MONEY · IN DOLLARS</span></button>
              <button type="button" data-testid="button-menu-inventory" className={btn} style={dark} onClick={onInventory}>{Icon.case}<span>INVENTORY (I)</span></button>
              <button type="button" data-testid="button-menu-body" className={btn} style={dark} onClick={onBody}>{Icon.people}<span>BODY &amp; STATS</span></button>
              <button type="button" data-testid="button-menu-skills" className={btn} style={dark} onClick={() => setView("skills")}>{Icon.org}<span>SKILL CABINET</span></button>
              <button type="button" data-testid="button-menu-wardrobe" className={btn} style={dark} onClick={() => setView("wardrobe")}>{Icon.tag}<span>WARDROBE</span></button>
              <button type="button" data-testid="button-menu-places" className={btn} style={dark} onClick={() => setView("places")}>{Icon.tag}<span>ADDRESS BOOK</span></button>
              {report && <button type="button" data-testid="button-menu-report" className={btn} style={dark} onClick={() => setView("report")}>{Icon.org}<span>MONEY REPORT</span></button>}
              {onContact && <button type="button" data-testid="button-menu-contact" className={btn} style={dark} onClick={onContact}>{Icon.org}<span>STATIC{contactNote ? ` · ${contactNote}` : ""}</span></button>}
              {onOffice && <button type="button" data-testid="button-menu-office" className={btn} style={dark} onClick={onOffice}>{Icon.org}<span>MY OFFICE</span></button>}
              {onCompany && <button type="button" data-testid="button-menu-company" className={btn} style={dark} onClick={onCompany}>{Icon.org}<span>COMPANY</span></button>}
              {onMarket && <button type="button" data-testid="button-menu-market" className={btn} style={dark} onClick={onMarket}>{Icon.org}<span>SECONDHAND{marketNote ? ` · ${marketNote}` : ""}</span></button>}
              {deals && <button type="button" data-testid="button-menu-deals" className={btn} style={dark} onClick={() => setView("deals")}>{Icon.org}<span>DEALS{deals.some((d) => !d.mine && d.status === "offered") ? " · NEW OFFER" : ""}</span></button>}
              {onQuests && <button type="button" data-testid="button-menu-quests" className={btn} style={dark} onClick={onQuests}>{Icon.tag}<span>QUESTS &amp; PARTY{questNote ? ` · ${questNote}` : ""}</span></button>}
              {onCourt && <button type="button" data-testid="button-menu-court" className={btn} style={dark} onClick={onCourt}>{Icon.tag}<span>SHADOW COURT{courtNote ? ` · ${courtNote}` : ""}</span></button>}
              <button type="button" data-testid="button-menu-news" className={btn} style={dark} onClick={() => { markNewsSeen(); setView("news"); }}>{Icon.tag}<span>TOWER NEWS{newsStamp() !== "0|0" && newsStamp() !== newsSeen() ? " · NEW" : ""}</span></button>
              <button type="button" data-testid="button-menu-record" className={btn} style={dark} onClick={() => setView("record")}>{Icon.tag}<span>RECORD{sentenceLeft(loadDetail()) > 0 ? " · SENTENCE" : ""}</span></button>
              {standing && <button type="button" data-testid="button-menu-standing" className={btn} style={dark} onClick={() => setView("standing")}>{Icon.org}<span>STANDING</span></button>}
              {onSuite && <button type="button" data-testid="button-menu-suite" className={btn} style={dark} onClick={onSuite}><span>⚙</span><span>SUITE SETTINGS</span></button>}
              {onRadio && <button type="button" data-testid="button-menu-radio" className={btn} style={dark} onClick={onRadio}><span>♪</span><span>OFFICE RADIO · {radioNote}</span></button>}
              <button type="button" data-testid="button-menu-map" className={btn} style={seg(mapOpen)} onClick={onMap}>{Icon.org}<span>TOWER MAP (M)</span></button>
              <button type="button" data-testid="button-menu-settings" className={btn} style={dark} onClick={() => setView("settings")}>{Icon.gear}<span>SETTINGS</span></button>
              {onUnstick && <button type="button" data-testid="button-menu-unstick" className={btn} style={dark} onClick={onUnstick}>{Icon.play}<span>STUCK? BACK TO THE LOBBY</span></button>}
            </div>
          </>
        )}

        {view === "skills" && (
          <div data-testid="panel-skill-file" className="space-y-2 font-mono text-xs">
            {(skills?.points ?? 0) > 0 && <div className="px-2 py-1 tracking-[0.2em]" style={{ border: "1px solid #82db93", color: "#82db93" }}>{skills!.points} POINT{skills!.points > 1 ? "S" : ""} TO PLACE</div>}
            {level && <div className="flex justify-between tracking-[0.2em]"><span>LEVEL {level.level}</span><span className="text-[#a8864f]">{level.into} / {level.need} XP</span></div>}
            <div className="text-[10px] tracking-[0.3em] text-[#a8864f]">THE BODY</div>
            <div className="grid grid-cols-2 gap-1">
              {(Object.keys(STAT_LABEL) as StatKey[]).map((k) => (
                <div key={k} className="flex items-center justify-between px-2 py-1" style={card}>
                  <span>{STAT_LABEL[k]}</span>
                  <span className="flex items-center gap-2">{stats[k] ?? 0}{(skills?.points ?? 0) > 0 && <button type="button" data-testid={`button-spend-${k}`} onClick={() => onSpendStat?.(k)} className="px-1.5" style={{ background: "#05060a", border: "1px solid #82db93", color: "#82db93" }}>+</button>}</span>
                </div>
              ))}
            </div>
            <div className="text-[10px] tracking-[0.3em] text-[#a8864f]">SKILL CABINET · ONE FOLDER PER INDUSTRY</div>
            <div className="space-y-1">
              {BUSINESS_INDUSTRY_GROUPS.map((g) => (
                <div key={g.label} className="flex items-center justify-between px-2 py-1" style={card}>
                  <span className="truncate">{g.label.toUpperCase()}</span>
                  <span className="flex items-center gap-2 text-[#a8864f]">{skills?.folders[g.label] ?? 0}/20{(skills?.points ?? 0) > 0 && <button type="button" data-testid={`button-folder-${g.label}`} onClick={() => onSpendFolder?.(g.label)} className="px-1.5" style={{ background: "#05060a", border: "1px solid #82db93", color: "#82db93" }}>+</button>}</span>
                </div>
              ))}
            </div>
            <div className="text-[10px] leading-4" style={{ color: (skills?.points ?? 0) > 0 ? "#82db93" : "#a8864f" }}>{(skills?.points ?? 0) > 0 ? `${skills!.points} SKILL POINT${skills!.points > 1 ? "S" : ""} TO PLACE · TAP + · CHOICES ARE PERMANENT` : "ONE SKILL POINT PER LEVEL. LEVEL UP TO EARN THE NEXT."}</div>
          </div>
        )}
        {view === "places" && <PlacesView places={places ?? []} here={here} onSave={onSavePlace} onGo={onGoPlace} onDelete={onDeletePlace} />}
        {view === "wardrobe" && (
          <div data-testid="panel-wardrobe" className="space-y-2 font-mono text-xs leading-5 text-[#a8864f]">
            <div>CLOTHES, HAIR AND BODY MODIFICATIONS CHANGE HERE.</div>
            <div>NOT OPEN YET: IT IS THE NEXT PIECE OF THE SUITCASE BEING BUILT.</div>
          </div>
        )}
        {view === "settings" && (
          <div data-testid="panel-settings" className="space-y-3">
            {/* nearby voice is passive, on by default; switch it off here for privacy (user, Dec 18) */}
            {(onMic || onChat) && (
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-[10px] tracking-[0.3em] text-[#a8864f]"><span>🎙</span><span>NEARBY</span></div>
                {onMic && <div className="grid grid-cols-2 gap-1.5">
                  <button type="button" data-testid="button-voice-on" className={btn} style={seg(!!micOn)} onClick={() => { if (!micOn) onMic(); }}><span>VOICE ON ({keyName(keyFor("voice"))})</span></button>
                  <button type="button" data-testid="button-voice-off" className={btn} style={seg(!micOn)} onClick={() => { if (micOn) onMic(); }}><span>OFF · PRIVATE</span></button>
                </div>}
                {onChat && <button type="button" data-testid="button-chat" className={btn} style={dark} onClick={onChat}><span>💬</span><span>TYPE A LINE ({keyName(keyFor("chat"))})</span></button>}
                {onFog && <button type="button" data-testid="button-fog" className={btn} style={seg(!!fogOn)} onClick={onFog}><span>{fogOn ? "PRIVACY FOG ON · CLEAR IT" : "PRIVACY FOG OFF · FOG THIS OFFICE"} ({keyName(keyFor("fog"))})</span></button>}
              </div>
            )}
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-[10px] tracking-[0.3em] text-[#a8864f]">{Icon.sound}<span>SOUND</span></div>
              <div className="grid grid-cols-2 gap-1.5">
                <button type="button" data-testid="button-menu-sound-on" className={btn} style={seg(!settings.muted)} onClick={() => onChange({ ...settings, muted: false })}>{Icon.sound}<span>ON ({keyName(keyFor("mute"))})</span></button>
                <button type="button" data-testid="button-menu-sound-off" className={btn} style={seg(settings.muted)} onClick={() => onChange({ ...settings, muted: true })}>{Icon.mute}<span>OFF ({keyName(keyFor("mute"))})</span></button>
              </div>
              {!settings.muted && (["master", "music", "ambience", "voices", "effects"] as const).map((k) => (
                <Slider key={k} label={k === "ambience" ? "TOWER SOUNDS" : k === "effects" ? "EFFECTS" : k.toUpperCase()} value={settings.volume[k]} onChange={(v) => onChange({ ...settings, volume: { ...settings.volume, [k]: v } })} testId={`slider-volume-${k}`} />
              ))}
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-[10px] tracking-[0.3em] text-[#a8864f]">{Icon.paint}<span>GRAPHICS</span></div>
              <div className="grid grid-cols-3 gap-1.5">
                {(["LETTERS", "SOFT", "PAINTED"] as const).map((label, i) => (
                  <button key={label} type="button" data-testid={`button-menu-gfx-${label.toLowerCase()}`} className={btn} style={seg(settings.paint === i)} onClick={() => onChange({ ...settings, paint: i as PaintLevel })}>{label}</button>
                ))}
              </div>
              <div className="text-[10px] tracking-[0.3em] text-[#a8864f]">QUALITY</div>
              <div className="grid grid-cols-4 gap-1.5">
                {(["auto", "high", "medium", "low"] as const).map((q) => (
                  <button key={q} type="button" data-testid={`button-menu-quality-${q}`} className={btn} style={seg(settings.quality === q)} onClick={() => onChange({ ...settings, quality: q })}>{q.toUpperCase()}</button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button type="button" data-testid="button-menu-look-clean" className={btn} style={seg(settings.clean)} onClick={() => onChange({ ...settings, clean: true })}>CLEAN</button>
                <button type="button" data-testid="button-menu-look-detailed" className={btn} style={seg(!settings.clean)} onClick={() => onChange({ ...settings, clean: false })}>DETAILED</button>
              </div>
              <div className="text-[10px] tracking-[0.3em] text-[#a8864f]">VIEW · RELOADS THE GAME</div>
              <div className="grid grid-cols-3 gap-1.5">
                {([["auto", "AUTO"], ["simple", "SIMPLE"], ["full", "FULL 3D"]] as const).map(([v, label]) => (
                  <button key={v} type="button" data-testid={`button-menu-view-${v}`} className={btn} style={seg(settings.view === v)} onClick={() => { if (settings.view === v) return; onChange({ ...settings, view: v }); setTimeout(() => window.location.reload(), 150); }}>{label}</button>
                ))}
              </div>
              <Slider label="BRIGHTNESS" value={(settings.brightness - 0.6) / 0.8} onChange={(v) => onChange({ ...settings, brightness: Math.round((0.6 + v * 0.8) * 100) / 100 })} testId="slider-brightness" />
              <button type="button" data-testid="button-menu-shadows" className={btn} style={seg(settings.shadows)} onClick={() => onChange({ ...settings, shadows: !settings.shadows })}><span>SHADOWS {settings.shadows ? "ON" : "OFF"}</span></button>
              <button type="button" data-testid="button-menu-fps" className={btn} style={seg(settings.fps)} onClick={() => onChange({ ...settings, fps: !settings.fps })}><span>FPS METER {settings.fps ? "ON" : "OFF"}</span></button>
            </div>
            <KeyboardMap />
            <div className="space-y-1" data-testid="panel-menu-controls">
              <div className="text-[10px] tracking-[0.3em] text-[#a8864f]">CONTROLS · PHONE</div>
              {[["USE BUTTON", "USE / TALK (SHOWS WHEN NEAR)"], ["TAP", "WALK THERE / ACT"], ["SWIPE UP", "JUMP"], ["SWIPE DOWN", "KNEEL"], ["SWIPE ← →", "DODGE"], ["LONG PRESS", "SNEAK ON / OFF"], ["DOUBLE TAP", "STRIKE"], ["DOUBLE TAP + HOLD", "GUARD"], ["WHEEL · LIT HALF", "USE WHAT YOU HOLD"], ["WHEEL · OTHER HALF", "SWITCH HANDS"], ["HOLD WHEEL + POINT", "PICK FROM SIX (BRIEFCASE)"]].map(([k, v]) => (
                <div key={k} className="flex justify-between gap-2 font-mono text-[10px] text-[#ffb347]"><span>{k}</span><span className="text-[#a8864f]">{v}</span></div>
              ))}
            </div>
          </div>
        )}

        </div>
      </AsciiFrame>
    </div>
  );
}

const card = { background: "#05060a", border: "1px solid #6b5433" } as const;

/** What the player holds: businesses and property. Money, stamina and the rest live on the fiat board, not here. */
function Portfolio({ org, job, hasPablo, property }: { org: string; job: string | null; hasPablo: boolean; property: { label: string; rentPerDay: number } | null }) {
  return (
    <div data-testid="panel-portfolio" className="space-y-2 font-mono">
      <div className="text-[10px] tracking-[0.3em] text-[#a8864f]">BUSINESSES</div>
      {org ? (
        <div className="space-y-1 px-2 py-2" style={card} data-testid="portfolio-org">
          <div className="flex items-center gap-2 text-sm">{Icon.org}<span className="truncate">{org.toUpperCase()}</span></div>
          <div className="text-[11px] tracking-[0.2em] text-[#a8864f]">{(job ?? "MEMBER").toUpperCase()} · SAAS SERVICES</div>
        </div>
      ) : (
        <div className="px-2 py-2 text-xs text-[#a8864f]" style={card}>NO BUSINESS YET. PICK ONE AT RECEPTION.</div>
      )}
      {hasPablo && (
        <div className="space-y-1 px-2 py-2" style={card} data-testid="portfolio-pablo">
          <div className="flex items-center gap-2 text-sm">{Icon.org}<span>PABLO CORP</span></div>
          <div className="text-[11px] tracking-[0.2em] text-[#a8864f]">OWNER · SHADOW TOWER</div>
          <BusinessPanel orgName="" compact />
        </div>
      )}
      <div className="text-[10px] tracking-[0.3em] text-[#a8864f]">PROPERTY</div>
      {property ? (
        <div className="flex items-center gap-2 px-2 py-2 text-sm" style={card} data-testid="portfolio-property">{Icon.floor}<span className="truncate">{property.label} · ƒ{property.rentPerDay}/DAY</span></div>
      ) : (
        <div className="px-2 py-2 text-xs leading-5 text-[#a8864f]" style={card} data-testid="portfolio-property">NO OFFICE, NO DESK, NO TERMINAL. BUY OR RENT A SUITE AT SHADOW SPACE.</div>
      )}
    </div>
  );
}

/** The address book: name the spot you are standing on, and go back to any saved place with a waypoint. */
function PlacesView({ places, here, onSave, onGo, onDelete }: { places: Place[]; here?: string; onSave?: (name: string) => void; onGo?: (p: Place) => void; onDelete?: (id: string) => void }) {
  const [name, setName] = useState("");
  const b = { background: "#05060a", border: "1px solid #6b5433", color: "#ffb347" };
  return (
    <div data-testid="panel-places" className="space-y-2 font-mono text-xs">
      <div className="text-[10px] tracking-[0.3em] text-[#a8864f]">MARK WHERE YOU STAND{here ? ` · ${here}` : ""}</div>
      <div className="flex gap-1">
        <input value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter" && name.trim()) { onSave?.(name.trim()); setName(""); } }} placeholder="NAME IT (MY DESK, THE GOOD COFFEE)" className="min-w-0 flex-1 px-2 py-1.5 uppercase" style={b} data-testid="input-place-name" />
        <button type="button" className="px-3" style={b} onClick={() => { if (!name.trim()) return; onSave?.(name.trim()); setName(""); }} data-testid="button-place-save">SAVE</button>
      </div>
      {places.length === 0 && <div className="text-[#a8864f]">NOTHING SAVED YET.</div>}
      {places.map((p) => (
        <div key={p.id} className="flex items-center gap-1">
          <button type="button" className="flex-1 truncate px-2 py-1.5 text-left" style={b} onClick={() => onGo?.(p)} data-testid={`button-place-go-${p.id}`}>{p.name.toUpperCase()} · FLOOR {p.floorId}</button>
          <button type="button" className="px-2 py-1.5" style={{ ...b, color: "#ff6b5a" }} onClick={() => onDelete?.(p.id)} aria-label={`Forget ${p.name}`}>✕</button>
        </div>
      ))}
    </div>
  );
}

/** A dark ASCII-style slider: label, bar and percent. Dragging or tapping the bar sets it (0 to 1). */
function Slider({ label, value, onChange, testId }: { label: string; value: number; onChange: (v: number) => void; testId: string }) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <label className="flex items-center gap-2 font-mono text-[10px] tracking-[0.15em] text-[#ffb347]">
      <span className="w-24 shrink-0 text-[#a8864f]">{label}</span>
      <input type="range" min={0} max={100} step={5} value={pct} data-testid={testId} onChange={(e) => onChange(Number(e.target.value) / 100)} className="h-6 flex-1" style={{ accentColor: "#ffb347", background: "transparent" }} />
      <span className="w-9 text-right">{pct}%</span>
    </label>
  );
}
