import { TvScreen } from "./TvScreen";
import { ItemSprite, hasSprite } from "./ItemSprite";
import { shapeOf } from "../data/item-shapes";
import { RIDE_LINES, onSale, quarterLabel, quarterOf } from "../data/releases";
import { BASEMENT_PLAN } from "../data/basements";
import type { DialogueReply } from "../data/dialogues";
import { atCost, atMarket } from "../data/pablo-corp";
import { DEVICES, STATIONS, albumById, trackAt, tuningLabel, type Album, type DeviceId, type Tuning } from "../data/stations";
import { jobById, jobTakenBy, jobsOnBoard, msLeft, type ActiveJob } from "../data/jobs";
import { CATALOG } from "../data/build";
import { broadcastAt } from "../data/radio";
import { dial } from "../data/office-radio";
import type { Plan } from "../data/debt";
import { fmtFiat } from "../data/economy";
import { listingFor } from "../data/listing";
import { monthlyRent, mortgageDown, slotById } from "../data/lease";
import { quotePlan } from "../data/debt";
import { PHONEBOOK, type PhoneLine } from "../data/phonebook";
import { StatusBoard } from "./TerminalLink";
import { AsciiFrame } from "./AsciiFrame";
import { PAYPHONE_CALL_FIAT } from "../data/staff";
import { Compass } from "./Compass";
import { payoffAmount } from "../data/debt";
import { Radar, type RadarPerson, type RadarPoi } from "./Radar";
import { useCoarsePointer } from "./SimControls";
import { DirectoryPanel } from "./Directory";
import { CORE, CORE_Y1 } from "../data/core";
import { isOpenTowerFloor } from "../data/tower-floors";
import { dockBoard, trucksToday } from "../data/shipments";
import { CARS, OPEN_BASEMENTS, SERVED_FLOORS, carAt as sweepAt, etaSeconds as sweepEta, nextCar, stairsPlan } from "../data/transit";
import { hasLive, liveCar, liveEta, liveNow } from "../data/elevators";
// the live cars from the city server when we have them, the clock sweep when we don't
const carAt = (id: (typeof CARS)[number], now: number) => { const l = hasLive() ? liveCar(id, liveNow()) : null; return l ? { car: id, floorId: l.floorId, doorsOpen: l.doorsOpen, direction: l.direction, moving: l.moving } : sweepAt(id, now); };
const etaSeconds = (id: (typeof CARS)[number], f: string, now: number) => (hasLive() ? liveEta(id, f) : sweepEta(id, f, now));
import { useEffect, useState, type ReactNode } from "react";
import type { Expression } from "../data/portraits";
import type { StatKey, Stats } from "../data/stats";
import { DialogueScene } from "./DialogueScene";
import { IV_FIAT, IV_SECONDS, MEDICINE } from "../data/medicine";
import { tradeFor, VEND_KING_STOCK } from "../data/trades";
import { CITY_KEY, cityName, lockdownLines } from "../data/city";
import type { TowerBasement, TowerFloor } from "../engine/types";

export type LobbyPanel =
  | { type: "dialogue"; title: string; script: string; portrait: string; mood: Expression; replies: DialogueReply[]; key: string; node: string; vars: Record<string, string> }
  | { type: "lift"; title: string }
  | { type: "stairs"; title: string }
  | { type: "realestate"; title: string }
  | { type: "forrent"; title: string; slotId: string }
  | { type: "radio"; title: string; /** an office's own radio (its suite) */ slot?: string }
  | { type: "jobs"; title: string }
  | { type: "directory"; title: string }
  | { type: "atm"; title: string }
  | { type: "vending"; title: string }
  | { type: "medicine"; title: string }
  | { type: "shop"; title: string; shop: string; online?: boolean }
  | { type: "bank"; title: string }
  | { type: "street"; title: string }
  | { type: "payphone"; title: string }
  | { type: "dockboard"; title: string };

const VENDING_ITEMS = VEND_KING_STOCK.map((v) => ({ id: v.name, label: v.name, price: v.price }));

type LobbyHudProps = {
  radarPois?: readonly RadarPoi[];
  radarPeople?: readonly RadarPerson[];
  onToggleMap?: () => void;
  onSkipLine?: () => void;
  viewQuarter?: number;
  facing?: "n" | "s" | "e" | "w";
  /** A CALLL HOME or PABLO PRIME plan (or admin): payphone calls are free. */
  phonePlan?: boolean;
  onPlaceCall?: (line: PhoneLine) => string | null;
  /** The tower map is hidden until asked for: the M key, or TOWER MAP in the terminal. */
  towerMap?: boolean;
  timeLabel: string;
  stamina: number;
  /** Hearts to draw: red artificial ones (10 hearts each, `blue` in old saves) then regular amber ones. */
  hearts?: { blue: number; red: number };
  /** The floor plan (one string per tile row) drawn inside the radar. */
  planRows?: readonly string[];
  cashFiat: number;
  bankFiat: number;
  debtFiat: number;
  onPayDebt: () => void;
  plan: Plan | null;
  planQuotes: Array<{ term: number; installment: number; total: number }>;
  onEnrollPlan: (term: number) => void;
  onPayInstallment: (all?: boolean) => void;
  netWorthFiat: number;
  orgName?: string;
  people?: readonly TowerPerson[];
  activeJob?: ActiveJob | null;
  onTakeJob?: (id: string) => void;
  /** the crews' open posts (NOW HIRING) and the one the player holds */
  crewOpenings?: Opening[];
  crewPost?: Opening | null;
  dayNow?: number;
  onSignOn?: (o: Opening) => void;
  onLeavePost?: () => void;
  /** shop prices move with your standing among the citizens */
  priceFactor?: number;
  onCollectJob?: () => void;
  canBuild?: boolean;
  onPlace?: (type: string) => void;
  /** The player's registered businesses (their orgs): the only names a suite sign may carry. */
  businesses?: string[];
  onRemove?: () => void;
  radioOn?: boolean;
  onToggleRadio?: () => void;
  onFindRadio?: () => void;
  /** [SIMPLE] the property on screen, when you own or control more than one. */
  property?: { name: string; slotId: string; at: number; of: number };
  onProperty?: (step: 1 | -1) => void;
  tuning?: Tuning;
  tuningStartedAt?: number;
  ownedMedia?: ReadonlyArray<{ album: Album; format: "tape" | "cd" }>;
  onTune?: (t: Tuning) => void;
  suiteLabel?: string;
  /** the suite the player holds, and its name, so its own sign panel lets them name it */
  ownSlotId?: string;
  ownSuiteName?: string;
  onNameSuite?: (name: string) => void;
  ownLogo?: { shape: string; fg: string; bg: string; glyph: string };
  ownLogoImage?: string;
  onRerollLogo?: () => void;
  onUploadLogo?: (dataUrl: string) => void;
  rentable?: Array<{ id: string; floorId: string; sizeSqM: number; rentFiatPerDay: number; buyPriceFiat: number }>;
  /** companies the player can buy suites for (user, Dec 21: a proxy buys offices for the company, no limit) */
  companies?: Array<{ orgId: number; orgName: string }>;
  onBuyForCompany?: (slotId: string, orgId: number) => void;
  onBuySuite?: (slotId: string) => void;
  /** A SHADOW SPACE agent meets you at the suite and lets you look around for ten minutes. */
  onTourSuite?: (slotId: string) => void;
  onRentSuite?: (slotId: string, term?: "rent" | "lease") => void;
  jobTitle?: string;
  playerX: number;
  playerY: number;
  /** [SIMPLE] where the radar centers when it is not on you (the office map) */
  radarCenter?: { x: number; y: number } | null;
  /** Which way the player faces, in degrees clockwise from north; the radar turns with it. */
  playerHeading?: number;
  floorWidth: number;
  floorHeight: number;
  currentFloorId: string;
  detailOpen: boolean;
  nearLabel: string;
  voucherDays: number | null;
  identity?: { creditScore: number; goldOz?: number; level: number; faction: string; race: string };
  panel: LobbyPanel | null;
  typedText: string;
  onReply: (index: number) => void;
  stats: Stats;
  floors: readonly TowerFloor[];
  basements: readonly TowerBasement[];
  onToggleDetails: () => void;
  onClosePanel: () => void;
  onSelectFloor: (floorId: string, stairs?: boolean, service?: boolean) => void;
  onDeposit: (amount?: number) => void;
  onWithdraw: (amount?: number) => void;
  onBuyVendingItem: (itemId: string, price: number) => void;
  /** what waits for you in the CITY WAREHOUSE on B1, by piece type */
  warehouse?: Partial<Record<string, number>>;
  /** VEND KING also opens the SHADOW SPACE listings */
  onOpenListings?: () => void;
  onBuyMedicine?: (id: string) => void;
  onBuyShopItem?: (shop: string, item: string) => void;
  onGoTo?: (tradeName: string) => void;
  /** How many of each item are on a shop's shelf, and minutes to the next delivery from the B1 dock. */
  shelfCount?: (shop: string, item: string, price: number) => number;
  /** Extra content under a shop's stock (a real enterprise's box). */
  shopExtra?: (shop: string) => ReactNode;
  nextDeliveryMin?: number;
  onShowSuite?: (slotId: string) => void;
  /** The APR the player's credit earns, for the mortgage numbers in listings. */
  aprBps?: number;
  onMortgage?: (slotId: string, term: number) => void;
  onOpenListing?: (slotId: string) => void;
  /** The Banco Ombra teller panel, rendered by the widget (it owns the bank state). */
  bankPanel?: ReactNode;
  onStartIv?: () => void;
};

type Opening = { unitName: string; title: string; since: number };
function JobsPanel({ active, onTake, onCollect, openings, post, dayNow = 0, onSignOn, onLeavePost }: { active: ActiveJob | null; onTake?: (id: string) => void; onCollect?: () => void; openings?: Opening[]; post?: Opening | null; dayNow?: number; onSignOn?: (o: Opening) => void; onLeavePost?: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const mine = active ? jobById(active.id) : null;
  if (active && mine) {
    const left = msLeft(active, now);
    const mm = String(Math.floor(left / 60000)).padStart(2, "0");
    const ss = String(Math.floor((left % 60000) / 1000)).padStart(2, "0");
    return (
      <div className="space-y-2" data-testid="panel-jobs-active">
        <p className="text-sm">{mine.title.toUpperCase()}</p>
        <p className="text-[11px] text-[#a8864f]">{mine.duty.toUpperCase()}</p>
        {left > 0 ? <p data-testid="text-job-timer" className="text-lg tracking-widest">{mm}:{ss}</p> : null}
        <button type="button" data-testid="button-job-collect" onClick={onCollect} disabled={left > 0} className="min-h-11 w-full border border-[#ffb347] bg-black px-3 font-mono text-sm tracking-[0.2em] text-[#ffb347] disabled:opacity-40">
          {left > 0 ? "WORKING" : `COLLECT ƒ${atMarket(mine.wageFiat)}`}
        </button>
      </div>
    );
  }
  return (
    <div className="space-y-2" data-testid="panel-jobs">
      {post ? (
        <div className="border border-[#6b5433] px-3 py-2" data-testid="panel-crew-post">
          <p className="text-[10px] tracking-[0.3em] text-[#00e5ff]">YOUR POST</p>
          <p className="text-xs text-[#ffb347]">{post.title.toUpperCase()} · {post.unitName.toUpperCase()}</p>
          <p className="text-[10px] text-[#a8864f]">JOBS PAY 25% MORE AND COUNT TOWARD THE CREW'S QUOTA</p>
          <button type="button" data-testid="button-post-leave" onClick={() => onLeavePost?.()} className="mt-1 min-h-9 w-full border border-[#6b5433] bg-black px-3 font-mono text-[10px] tracking-[0.2em] text-[#a8864f]">LEAVE THE POST</button>
        </div>
      ) : openings && openings.length > 0 ? (
        <div className="space-y-1" data-testid="panel-openings">
          <p className="text-[10px] tracking-[0.3em] text-[#00e5ff]">NOW HIRING · {openings.length} {openings.length === 1 ? "POST" : "POSTS"} ON THE CREWS</p>
          {openings.slice(0, 4).map((o, i) => (
            <button key={`${o.unitName}-${i}`} type="button" data-testid={`button-post-${i}`} onClick={() => onSignOn?.(o)} className="block min-h-10 w-full border border-[#6b5433] bg-black px-3 py-1 text-left font-mono text-xs text-[#ffb347]">
              <span className="block">SIGN ON · {o.title.toUpperCase()}</span>
              <span className="block text-[10px] text-[#a8864f]">{o.unitName.toUpperCase()} · OPEN {Math.max(0, dayNow - o.since)} DAYS</span>
            </button>
          ))}
        </div>
      ) : null}
      <a href="/classifieds" target="_top" data-testid="link-real-jobs" className="flex min-h-11 w-full items-center justify-center border border-[#ff3ea5] bg-black px-3 font-mono text-xs tracking-[0.2em] text-[#ff3ea5]">REAL PEOPLE ARE HIRING</a>
      <p className="text-[10px] tracking-[0.3em] text-[#00e5ff]">PABLO CORP · THIS HOUR</p>
      {jobsOnBoard(now).map((j, i) => (
        <button key={j.id} type="button" disabled={!!jobTakenBy(i)} data-testid={`button-job-${j.id}`} onClick={() => onTake?.(j.id)} className="block min-h-11 w-full border border-[#6b5433] bg-black px-3 py-1 text-left font-mono text-xs text-[#ffb347]">
          <span className="block">{j.title.toUpperCase()} · ƒ{atMarket(j.wageFiat)}</span>
          <span className="block text-[10px] text-[#a8864f]">{jobTakenBy(i) ? `TAKEN · ${jobTakenBy(i)!.toUpperCase()} IS ON IT` : `${j.duty.toUpperCase()} · ${j.minutes} MIN`}</span>
        </button>
      ))}
    </div>
  );
}

const DEVICE_BY_TITLE: Record<string, DeviceId> = { "STEREO SYSTEM": "stereo", "CRT TV": "tv", RADIO: "radio", "POCKET RADIO": "pocket-radio", BOOMBOX: "boombox", "CD PLAYER": "cd-player" };
type Media = { album: Album; format: "tape" | "cd" };
/** The tuner (user, Dec 18): stations to change, your tapes and CDs if this set takes them, and the power switch. */
function RadioPanel({ on: radioOn, onToggle, onFind, title, tuning, startedAt, owned, onTune }: { on: boolean; onToggle?: () => void; onFind?: () => void; title: string; tuning?: Tuning; startedAt?: number; owned: readonly Media[]; onTune?: (t: Tuning) => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t); }, []);
  const dev = DEVICES[DEVICE_BY_TITLE[title] ?? "radio"];
  const on = broadcastAt(now);
  const playingAlbum = tuning?.kind === "album" ? albumById(tuning.albumId) : undefined;
  const row = "flex w-full items-center gap-2 px-2 py-1.5 text-left text-[11px]";
  const [watching, setWatching] = useState(false);
  const isTv = DEVICE_BY_TITLE[title] === "tv";
  return (
    <div className="space-y-1.5" data-testid="panel-radio">
      {isTv && <button type="button" data-testid="button-tv-watch" onClick={() => setWatching(true)} className="min-h-10 w-full border border-[#5ae8ff] bg-black px-3 font-mono text-xs tracking-[0.25em] text-[#5ae8ff]">▶ WATCH SPELUNKR</button>}
      {watching && <TvScreen onClose={() => setWatching(false)} />}
      {/* the whole radio in one row (user, Dec 23: "hard to toggle and change station"): last station, power, next station */}
      <div className="flex gap-1.5">
        {dev.stations && <button type="button" data-testid="button-radio-prev" aria-label="Previous station" onClick={() => tuning && onTune?.(dial(tuning, -1))} className="h-14 w-16 border border-[#ffb347] bg-black text-2xl text-[#ffb347]">◀</button>}
        <button type="button" data-testid="button-radio-toggle" onClick={onToggle} className="h-14 flex-1 border font-mono text-sm tracking-[0.2em]" style={{ borderColor: "#ff7ad9", background: radioOn ? "#ff7ad9" : "#000", color: radioOn ? "#000" : "#ff7ad9" }}>{radioOn ? "ON" : "OFF"}<span className="block text-[10px] tracking-[0.15em]">{radioOn ? "TAP TO TURN OFF" : "TAP TO TURN ON"}</span></button>
        {dev.stations && <button type="button" data-testid="button-radio-next" aria-label="Next station" onClick={() => tuning && onTune?.(dial(tuning, 1))} className="h-14 w-16 border border-[#ffb347] bg-black text-2xl text-[#ffb347]">▶</button>}
      </div>
      {tuning && <p className="text-center text-xs" style={{ color: radioOn ? "#5ae8ff" : "#7d6a4a" }} data-testid="text-now-playing">♪ {tuningLabel(tuning)}{radioOn && playingAlbum && startedAt ? ` · “${trackAt(playingAlbum, startedAt, now)}”` : ""}</p>}
      {onFind && <button type="button" data-testid="button-radio-find" onClick={onFind} className="min-h-10 w-full border border-[#6b5433] bg-black font-mono text-[11px] tracking-[0.2em] text-[#ffb347]">SHOW ME WHERE IT IS</button>}
      {dev.stations && (
        <>
          <p className="pt-1 text-[10px] tracking-[0.3em] text-[#a8864f]">STATIONS</p>
          {STATIONS.map((s) => {
            const live = tuning?.kind === "station" && tuning.stationId === s.id;
            return (
              <button key={s.id} type="button" className={row} style={{ background: live ? "#2a1d08" : "#05060a", color: "#ffb347", border: "1px solid #3a2c18" }} data-testid={`button-station-${s.id}`} onClick={() => onTune?.({ kind: "station", stationId: s.id })}>
                <span className="w-10 text-[#5ae8ff]">{s.freq}</span><span>{s.name}<span className="block text-[10px] text-[#a8864f]">{s.tagline}</span></span>{live && <span className="ml-auto">●</span>}
              </button>
            );
          })}
        </>
      )}
      <p className="pt-1 text-[10px] tracking-[0.3em] text-[#a8864f]">YOUR TAPES AND CDS</p>
      {owned.length === 0 && <p className="text-[10px] text-[#a8864f]">NONE YET. 33 RPM IN THE LOBBY SELLS EVERY ALBUM ON TAPE AND CD.</p>}
      {owned.map((m) => {
        const ok = m.format === "tape" ? dev.tape : dev.cd;
        const live = tuning?.kind === "album" && tuning.albumId === m.album.id && tuning.format === m.format;
        return (
          <button key={`${m.album.id}-${m.format}`} type="button" disabled={!ok} className={row} style={{ background: live ? "#0c2a30" : "#05060a", color: ok ? "#5ae8ff" : "#5b4a33", border: "1px solid #1d4a52" }} data-testid={`button-media-${m.album.id}-${m.format}`} onClick={() => onTune?.({ kind: "album", albumId: m.album.id, format: m.format })}>
            <span className="w-10">{m.format === "tape" ? "TAPE" : "CD"}</span><span>{m.album.title}<span className="block text-[10px] text-[#a8864f]">{m.album.artist}{ok ? "" : ` · THIS SET TAKES NO ${m.format === "tape" ? "TAPES" : "CDS"}`}</span></span>{live && <span className="ml-auto">●</span>}
          </button>
        );
      })}
      {tuning?.kind === "station" && tuning.stationId === "shadow" && <p data-testid="text-radio-line" className="min-h-[3rem] pt-1 text-xs leading-snug"><span className="text-[10px] tracking-[0.3em] text-[#00e5ff]">{on.kind === "ad" ? "SPONSORED · " : "TOWER NEWS · "}</span>{on.line}</p>}
      <p className="text-[10px] text-[#a8864f]">{dev.carried ? "PLAYS FROM YOUR HAND." : "QUIETER THE FARTHER YOU WALK. A STEREO SOUNDS BEST; A POCKET RADIO IS TINNY."}</p>
    </div>
  );
}
function LiftPanel({ currentFloorId, floors, basements, onSelectFloor }: { currentFloorId: string; floors: readonly TowerFloor[]; basements: readonly TowerBasement[]; onSelectFloor: (floorId: string, stairs?: boolean, service?: boolean) => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, []);
  const arrow = (d: "up" | "down") => (d === "up" ? "▲" : "▼");
  return (
    <div className="space-y-2" data-testid="panel-lift">
      <div className="grid grid-cols-4 gap-1 text-[11px]" data-testid="lift-cars">
        {CARS.map((id) => {
          const s = carAt(id, now);
          const wait = etaSeconds(id, currentFloorId, now);
          return (
            <div key={id} className="border border-[#a8864f] bg-black px-1 py-1 text-center text-[#ffb347]" data-testid={`lift-car-${id}`}>
              <div>{id}</div>
              <div>{s.floorId} {s.moving ? arrow(s.direction) : "·"}</div>
              <div className="opacity-70">{wait === 0 ? "OPEN" : (Number.isFinite(wait) ? `${Math.ceil(wait)}S` : "IDLE")}</div>
            </div>
          );
        })}
      </div>
      {floors.map((floor) => {
        const open = SERVED_FLOORS.includes(floor.id);
        const here = floor.id === currentFloorId;
        const wait = here ? 0 : Math.ceil(nextCar(currentFloorId, now).wait);
        return (
          <InlineAction key={floor.id} testId={`button-floor-${floor.id}`} onClick={() => onSelectFloor(floor.id)} disabled={here}>
            {floor.id} · {floor.label}{here ? " · YOU ARE HERE" : open ? (hasLive() ? " · CALL" : ` · ${wait === 0 ? "CAR HERE" : `~${wait}S`}`) : " · UNDER CONSTRUCTION"}
          </InlineAction>
        );
      })}
      {basements.map((floor) => (
        <InlineAction key={floor.id} testId={`button-floor-${floor.id}`} onClick={() => onSelectFloor(floor.id)}>
          {floor.id} · SERVICE ELEVATOR
        </InlineAction>
      ))}
    </div>
  );
}

/** The service elevator: the lobby and the basements, B1 to B6 (all open since Dec 19). */
function ServicePanel({ currentFloorId, floors, basements, onSelectFloor }: { currentFloorId: string; floors: readonly TowerFloor[]; basements: readonly TowerBasement[]; onSelectFloor: (floorId: string, stairs?: boolean, service?: boolean) => void }) {
  // the freight car stops at every open floor (user, Dec 21: rides must take the service elevator), lobby and basements
  const upper = floors.filter((f) => f.id !== "01" && !f.id.startsWith("B") && SERVED_FLOORS.includes(f.id)).map((f) => ({ id: f.id, label: (f.label ?? "").toUpperCase() })).reverse();
  const stops = [...upper, { id: "01", label: "LOBBY" }, ...basements.map((b) => ({ id: b.id, label: b.id === "B1" ? "THE DOCK" : (BASEMENT_PLAN as Record<string, { label: string }>)[b.id]?.label ?? b.departments[0]?.toUpperCase() ?? "" }))];
  return (
    <div className="space-y-1" data-testid="panel-service">
      {stops.map((f) => {
        const here = f.id === currentFloorId;
        const open = f.id === "01" || OPEN_BASEMENTS.includes(f.id) || SERVED_FLOORS.includes(f.id);
        return (
          <InlineAction key={f.id} testId={`button-service-${f.id}`} onClick={() => onSelectFloor(f.id, false, true)} disabled={here || !open}>
            {f.id} · {f.label}{here ? " · YOU ARE HERE" : open ? "" : " · CLOSED"}
          </InlineAction>
        );
      })}
    </div>
  );
}

/** The elevators, always on show at the top of the screen while you are by the elevator banks: no click needed to see them. */
function LiftBoard({ currentFloorId, floors, onSelectFloor }: { currentFloorId: string; floors: readonly TowerFloor[]; onSelectFloor: (floorId: string, stairs?: boolean, service?: boolean) => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, []);
  const arrow = (d: "up" | "down") => (d === "up" ? "▲" : "▼");
  return (
    <div data-testid="panel-lift-board" className="pointer-events-auto absolute left-1/2 top-2 z-20 -translate-x-1/2" style={{ width: "min(94vw, 460px)" }}>
      <AsciiFrame title="ELEVATORS">
        <div className="grid grid-cols-6 gap-1 text-center text-[11px] text-[#ffb347]" data-testid="lift-cars">
          {CARS.map((id) => {
            const st = carAt(id, now);
            const wait = etaSeconds(id, currentFloorId, now);
            return (
              <div key={id} data-testid={`lift-car-${id}`} style={{ backgroundColor: "#05060a" }}>
                <div className="opacity-70">{id}</div>
                <div>{st.floorId}{st.moving ? arrow(st.direction) : "·"}</div>
                <div className="opacity-70">{wait === 0 ? "OPEN" : (Number.isFinite(wait) ? `${Math.ceil(wait)}S` : "IDLE")}</div>
              </div>
            );
          })}
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {floors.map((f) => {
            const open = SERVED_FLOORS.includes(f.id);
            const here = f.id === currentFloorId;
            return (
              <button key={f.id} type="button" data-testid={`button-floor-${f.id}`} disabled={here || !open} onClick={() => onSelectFloor(f.id)}
                style={{ backgroundColor: here ? "#2a1d0a" : "#0b0a10", color: open ? "#ffb347" : "#6b5a3a", border: "1px solid #6b5433", minWidth: 40, minHeight: 32 }}
                className="px-2 text-xs disabled:cursor-not-allowed disabled:opacity-60">
                {f.id}
              </button>
            );
          })}
        </div>
      </AsciiFrame>
    </div>
  );
}

function StairsPanel({ currentFloorId, floors, stamina, onSelectFloor }: { currentFloorId: string; floors: readonly TowerFloor[]; stamina: number; onSelectFloor: (floorId: string, stairs?: boolean, service?: boolean) => void }) {
  const options = floors.map((f) => ({ f, plan: stairsPlan(currentFloorId, f.id, stamina) })).filter(({ f, plan }) => f.id !== currentFloorId && (plan.ok || plan.reason !== "NOT OPEN"));
  return (
    <div className="space-y-2" data-testid="panel-stairs">
      {options.map(({ f, plan }) => (
        <InlineAction key={f.id} testId={`button-stairs-${f.id}`} disabled={!plan.ok} onClick={() => onSelectFloor(f.id, true)}>
          {Number(f.id) > Number(currentFloorId) ? "UP" : "DOWN"} · {f.id}{plan.ok ? ` · ${plan.flights} FLIGHT${plan.flights > 1 ? "S" : ""} · −${plan.quarters}/4 ♥` : ` · ${plan.reason}`}
        </InlineAction>
      ))}
      <p className="text-xs opacity-70">A QUARTER HEART PER FLIGHT · FOUR FLIGHTS AT MOST</p>
    </div>
  );
}

function InlineAction({ children, onClick, disabled, testId }: {
  children: ReactNode;
  onClick: () => void;
  disabled?: boolean;
  testId: string;
}) {
  return (
    <button
      type="button"
      data-testid={testId}
      disabled={disabled}
      onClick={onClick}
      className="block w-full appearance-none bg-transparent text-left text-sm text-[#ffb347] transition-colors hover:text-[#fff0c6] disabled:cursor-not-allowed disabled:opacity-35"
    >
      {children}
    </button>
  );
}

/** The tower as a picture: floors stacked up from the ground line, basements below, and a marker where you are. No numbers. */
/** People actually on the current floor, x as 0..1 across it. Floors that are not loaded are not simulated, so they show no people. */
export type TowerPerson = { x: number; y?: number; you: boolean };

function TowerSide({ floors, basements, currentFloorId, people = [] }: { floors: readonly TowerFloor[]; basements: readonly TowerBasement[]; currentFloorId: string; people?: readonly TowerPerson[] }) {
  const stack = [...floors.slice().reverse(), ...basements];
  const n = stack.length;
  const rowH = Math.min(9, 84 / n);
  const groundIndex = floors.length;
  return (
    <svg data-testid="tower-side" viewBox={`0 0 40 ${n * rowH + 4}`} width="44" height={Math.round((n * rowH + 4) * 1.1)} role="img" aria-label="Tower side view with your floor marked" className="overflow-visible">
      {stack.map((floor, i) => {
        const here = floor.id === currentFloorId;
        const y = 2 + i * rowH;
        const under = i >= groundIndex;
        return (
          <g key={floor.id}>
            <rect x="10" y={y} width="24" height={rowH - 1} fill={here ? "rgba(255,255,255,.32)" : under ? "rgba(40,40,40,.6)" : "rgba(255,255,255,.06)"} stroke={here ? "#ffffff" : under ? "rgba(150,150,150,.45)" : "rgba(255,255,255,.4)"} strokeWidth={here ? 1.2 : 0.6} />
            {[14, 20, 26, 30].map((wx) => <rect key={wx} x={wx} y={y + 1.5} width="2.4" height={Math.max(1.2, rowH - 4)} fill={here ? "#ffffff" : floor.id === "01" || isOpenTowerFloor(floor.id) ? "rgba(255,255,255,.45)" : "rgba(80,80,80,.5)"} />)}
            {here && people.map((p, k) => <circle key={k} cx={11 + p.x * 22} cy={y + rowH / 2} r={p.you ? 1.6 : 0.9} fill={p.you ? "#ffffff" : "#00e5ff"}>{p.you && <animate attributeName="opacity" values="1;0.35;1" dur="1.4s" repeatCount="indefinite" />}</circle>)}
            {here && <path d={`M2 ${y + rowH / 2 - 3}l6 3-6 3z`} fill="#ffffff" />}
          </g>
        );
      })}
      <path d={`M4 ${2 + groundIndex * rowH - 0.5}h34`} stroke="#35ff6a" strokeWidth="0.8" strokeDasharray="2 1.5" />
    </svg>
  );
}

export function LobbyHud({
  towerMap = false,
  radarPois = [],
  radarPeople = [],
  onToggleMap,
  phonePlan = false,
  onPlaceCall,
  timeLabel,
  stamina,
  hearts = { blue: 0, red: 5 },
  planRows,
  cashFiat,
  bankFiat,
  debtFiat,
  onPayDebt,
  plan,
  planQuotes,
  onEnrollPlan,
  onPayInstallment,
  netWorthFiat,
  orgName,
  people,
  activeJob = null,
  onTakeJob,
  crewOpenings,
  crewPost,
  dayNow,
  onSignOn,
  onLeavePost,
  priceFactor,
  onCollectJob,
  canBuild = false,
  onPlace,
  businesses,
  onRemove,
  radioOn = false,
  onToggleRadio,
  onFindRadio,
  property,
  onProperty,
  tuning,
  tuningStartedAt,
  ownedMedia,
  onTune,
  suiteLabel,
  ownSlotId,
  ownSuiteName,
  onNameSuite,
  ownLogo,
  ownLogoImage,
  onRerollLogo,
  onUploadLogo,
  rentable = [],
  companies = [],
  onBuyForCompany,
  onBuySuite,
  onTourSuite,
  onRentSuite,
  jobTitle,
  playerX,
  viewQuarter = 0,
  facing,
  playerY,
  radarCenter,
  playerHeading = 0,
  floorWidth,
  floorHeight,
  detailOpen,
  nearLabel,
  voucherDays,
  identity = { creditScore: 680, level: 1, faction: "—", race: "—" },
  panel,
  typedText,
  onSkipLine,
  onReply,
  stats,
  floors,
  currentFloorId,
  basements,
  onToggleDetails,
  onClosePanel,
  onSelectFloor,
  onDeposit,
  onWithdraw,
  onBuyVendingItem,
  warehouse,
  onOpenListings,
  onBuyMedicine,
  onBuyShopItem,
  onGoTo,
  shelfCount,
  shopExtra,
  nextDeliveryMin,
  onShowSuite,
  aprBps,
  onMortgage,
  onOpenListing,
  bankPanel,
  onStartIv,
}: LobbyHudProps) {
  const [fiatOpen, setFiatOpen] = useState(false);
  useEffect(() => { if (fiatOpen) window.dispatchEvent(new CustomEvent("sm-overlay", { detail: "fiat" })); }, [fiatOpen]);
  useEffect(() => { const on = (e: Event) => { if ((e as CustomEvent).detail !== "fiat") setFiatOpen(false); }; window.addEventListener("sm-overlay", on); return () => window.removeEventListener("sm-overlay", on); }, []);
  // phones get one slim status bar and no always-on radar (user, Dec 17: the map lives in TERMINAL LINK > MAP)
  const phone = useCoarsePointer();
  return (
    <>
      <div
        data-testid="label-nearby"
        className="pointer-events-none absolute left-1/2 top-16 -translate-x-1/2 text-[13px] font-semibold tracking-[0.22em] text-[#ffb347] transition-opacity duration-500 sm:text-base"
        style={{ opacity: nearLabel ? 1 : 0 }}
      >
        {nearLabel}
      </div>

      <div data-testid="panel-hud-status" className={`absolute left-3 top-3 max-w-[calc(100vw-116px)] text-[#ffb347] sm:left-6 sm:top-5 ${phone ? "flex flex-wrap items-center gap-x-2 rounded-md px-2" : "rounded-lg px-3 py-2"}`} style={{ background: "#000", border: phone ? "1px solid #ffb347" : "2px solid #ffb347", boxShadow: "0 0 12px rgba(0,0,0,.8)" }}>
        <button
          type="button"
          data-testid="button-stamina-details"
          onClick={onToggleDetails}
          className={`block text-left font-mono text-[#ffb347] focus-visible:outline focus-visible:outline-1 focus-visible:outline-[#ffb347] ${phone ? "min-h-9 text-sm tracking-[-0.02em]" : "text-lg tracking-[0.16em]"}`}
          aria-expanded={detailOpen}
          aria-label="Show character details"
        >
          {/* hearts are always laid out one by one (user, Dec 19), phones too; the row wraps */}
          <span className="inline-flex flex-wrap items-center" style={{ maxWidth: phone ? 190 : 420, rowGap: 0 }}>
          {/* the row grows to the right with every level; blue artificial hearts (ten hearts each) come first and fill first */}
          {Array.from({ length: hearts.blue }, (_, index) => {
            const fill = Math.max(0, Math.min(40, stamina - index * 40)) * 2.5;
            return (
              <span key={`b${index}`} aria-hidden="true" data-testid="heart-artificial" className="relative inline-block" style={{ color: "#4a0d16", fontSize: "1.35em", lineHeight: 1 }}>
                ♥
                <span className="absolute inset-y-0 left-0 overflow-hidden whitespace-nowrap" style={{ width: `${fill}%`, color: "#ff2a45", textShadow: "0 0 7px rgba(255,42,69,.8)" }}>♥</span>
              </span>
            );
          })}
          {Array.from({ length: hearts.red }, (_, index) => {
            // stamina is in quarter hearts; each heart fills from the left in quarter steps
            const fill = Math.max(0, Math.min(4, stamina - hearts.blue * 40 - index * 4)) * 25;
            return (
              <span key={index} aria-hidden="true" className="relative inline-block" style={{ color: "#59452d" }}>
                ♥
                <span className="absolute inset-y-0 left-0 overflow-hidden whitespace-nowrap" style={{ width: `${fill}%`, color: "#ffb347" }}>♥</span>
              </span>
            );
          })}
          </span>
        </button>
        {detailOpen && (
          <div data-testid="panel-character-details" className="mt-2 w-full space-y-1 bg-black/75 py-1 pr-4 font-mono text-xs text-[#ffb347]">
            <div>NET WORTH ƒ{fmtFiat(netWorthFiat)}</div>
            {plan && <div data-testid="text-plan">PLAN ƒ{fmtFiat(plan.balance)} · BANCO OMBRA</div>}
            {debtFiat > 0 && <div data-testid="text-debt">DEBT ƒ{fmtFiat(debtFiat)} · BANCO OMBRA</div>}
            <div>CREDIT —</div>
            <div data-testid="text-org">ORG {orgName ? orgName.toUpperCase() : "—"}</div>
            {suiteLabel && <div data-testid="text-suite">{suiteLabel}</div>}
            {canBuild && (
              <div data-testid="panel-build" className="space-y-1 border border-[#6b5433] bg-black p-2">
                <div className="text-[10px] tracking-[0.25em] text-[#a8864f]">BUILD IN FRONT OF YOU</div>
                <div className="flex flex-wrap gap-1">
                  {CATALOG.map((c) => (
                    <button key={c.type} type="button" data-testid={`button-build-${c.type}`} onClick={() => onPlace?.(c.type)} className="min-h-9 border border-[#ffb347] bg-black px-2 text-[11px] text-[#ffb347]">
                      {c.label} {(warehouse?.[c.type] ?? 0) > 0 ? `· ${warehouse?.[c.type]} IN WAREHOUSE` : `ƒ${c.priceFiat}`}
                    </button>
                  ))}
                  <button type="button" data-testid="button-build-remove" onClick={() => onRemove?.()} className="min-h-9 border border-[#a8864f] bg-black px-2 text-[11px] text-[#a8864f]">TAKE BACK</button>
                </div>
              </div>
            )}
            <div data-testid="text-job-title">JOB TITLE {jobTitle ? jobTitle.toUpperCase() : "—"}</div>
            <div>HOSTEL VOUCHER {voucherDays === null ? "—" : `${voucherDays} DAYS`}</div>
          </div>
        )}
        <div data-testid="text-lobby-time" className={`font-mono tracking-widest ${phone ? "text-xs" : "mt-1 text-sm"}`} style={phone ? { paddingLeft: 8, borderLeft: "1px solid #59452d" } : undefined}>{timeLabel}<span data-testid="text-level" style={{ marginLeft: 8 }} className={`text-[10px] tracking-[0.2em] text-[#8a7350] ${phone ? "max-[374px]:hidden" : ""}`}>LV {identity.level}</span></div>
        <button type="button" data-testid="button-fiat" onClick={() => setFiatOpen((v) => !v)} aria-expanded={fiatOpen} className={`pointer-events-auto flex items-center gap-2 pr-1 font-mono text-[#ffb347] ${phone ? "min-h-9 text-xs" : "mt-1 text-sm"}`} style={{ background: "transparent", ...(phone ? { paddingLeft: 8, borderLeft: "1px solid #59452d" } : {}) }}>
          <span data-testid="text-player-cash">ƒ{fmtFiat(cashFiat)}</span>
          <span className={`h-[2px] bg-[#59452d] ${phone ? "hidden" : "w-20"}`} aria-hidden="true">
            <span className="block h-full bg-[#ffb347] transition-[width]" style={{ width: `${Math.max(0, Math.min(100, cashFiat))}%` }} />
          </span>
          <span aria-hidden="true" className="text-[10px]">{fiatOpen ? "▲" : "▼"}</span>
        </button>
        {property && (
          <div data-testid="panel-property" className="flex w-full items-center font-mono" style={{ borderTop: "1px solid #59452d", marginTop: 4 }}>
            <button type="button" data-testid="button-property-prev" aria-label="Previous property" onClick={() => onProperty?.(-1)} className="pointer-events-auto h-10 w-11 bg-black text-base text-[#ffb347]">◀</button>
            <div data-testid="text-property" className="min-w-0 flex-1 text-center text-[11px] leading-tight"><div className="truncate">{property.name.toUpperCase()}</div><div className="text-[10px] text-[#a8864f]">{property.slotId} · {property.at} OF {property.of}</div></div>
            <button type="button" data-testid="button-property-next" aria-label="Next property" onClick={() => onProperty?.(1)} className="pointer-events-auto h-10 w-11 bg-black text-base text-[#ffb347]">▶</button>
          </div>
        )}
        {fiatOpen && (
          <div data-testid="panel-fiat" role="button" tabIndex={0} onClick={() => setFiatOpen(false)} onKeyDown={(e) => { if (e.key === "Escape" || e.key === "Enter") setFiatOpen(false); }} className="pointer-events-auto absolute left-0 top-full mt-2" style={{ zIndex: 30, width: phone ? "min(300px, calc(100vw - 24px))" : 300, maxHeight: phone ? "calc(100dvh - 300px)" : undefined, overflowY: "auto" }}>
            <AsciiFrame>
              <StatusBoard compact s={{ stamina, cash: cashFiat, bank: bankFiat, debt: debtFiat, netWorth: netWorthFiat, time: timeLabel, floor: currentFloorId, org: orgName ?? null, job: jobTitle ?? null, voucherDays: voucherDays ?? null, ...identity }} />
            </AsciiFrame>
          </div>
        )}
      </div>

      {/^\d/.test(currentFloorId) && playerX >= CORE.west.back - 2 && playerX <= CORE.east.back + 2 && playerY >= CORE.y0 - 3 && playerY <= CORE_Y1 + 3 && (!panel || panel.type === "lift") && <LiftBoard currentFloorId={currentFloorId} floors={floors} onSelectFloor={onSelectFloor} />}
      {!fiatOpen && !(panel && (phone || panel.type === "dialogue")) && (

        <Radar rows={planRows} px={radarCenter?.x ?? playerX} py={radarCenter?.y ?? playerY} heading={playerHeading} pois={radarPois} people={radarPeople} expanded={towerMap} alwaysTower={!phone || towerMap} onToggle={() => onToggleMap?.()}
          tower={<TowerSide floors={floors} basements={basements} currentFloorId={currentFloorId} people={people} />} />
      )}

      {panel?.type === "dialogue" && (
        <DialogueScene title={panel.title} portrait={panel.portrait} mood={panel.mood} typedText={typedText} fullText={panel.script} onSkip={onSkipLine} replies={panel.replies} stats={stats} onReply={onReply} onClose={onClosePanel} />
      )}
      {panel && panel.type !== "dialogue" && (
        <AsciiFrame
          modal
          testId={`panel-${panel.type}`}
          title={panel.title ?? panel.type.toUpperCase()}
          onClose={onClosePanel}
          className="absolute bottom-24 left-1/2 max-h-[min(52vh,calc(100dvh-330px))] w-[min(360px,calc(100vw-32px))] -translate-x-1/2 overflow-y-auto text-left"
        >
          {panel.type === "dialogue" && (
            <div className="flex gap-3">
              <div
                data-testid="portrait-placeholder"
                aria-label={`${panel.portrait} portrait placeholder`}
                className="flex h-16 w-14 shrink-0 items-center justify-center bg-[#102015] text-2xl text-[#82db93]"
              >
                <span aria-hidden="true">╱◉╲</span>
              </div>
              <p data-testid="text-dialogue" className="min-h-16 text-xs leading-5 text-[#c9d9c5]">
                {typedText}
                <span className="animate-pulse text-[#ffb347]">▌</span>
              </p>
            </div>
          )}
          {panel.type === "jobs" && <JobsPanel active={activeJob} onTake={onTakeJob} onCollect={onCollectJob} openings={crewOpenings} post={crewPost} dayNow={dayNow} onSignOn={onSignOn} onLeavePost={onLeavePost} />}
          {panel.type === "directory" && <DirectoryPanel here={currentFloorId} onGo={onGoTo} own={ownSlotId ? { floorId: ownSlotId.slice(0, 2), name: ownSuiteName ?? "" } : undefined} />}
          {panel.type === "radio" && <RadioPanel on={radioOn} onToggle={onToggleRadio} onFind={onFindRadio} title={panel.title} tuning={tuning} startedAt={tuningStartedAt} owned={ownedMedia ?? []} onTune={onTune} />}
          {panel.type === "realestate" && (
            <div className="space-y-2" data-testid="panel-realestate">
              {suiteLabel && <p className="text-xs">YOU HOLD {suiteLabel}</p>}
              {!suiteLabel && rentable.length === 0 && <p className="text-xs opacity-80">NOTHING FREE RIGHT NOW</p>}
              {rentable.length > 0 && <p className="text-xs" style={{ color: "#82db93" }}>{rentable.length} SUITES FREE · CHEAPEST TO OWN FIRST. TAP ONE FOR THE FULL LISTING; SHOW ME MARKS IT ON YOUR MAP.</p>}
              {[...rentable].sort((a, b) => a.buyPriceFiat - b.buyPriceFiat).map((s) => {
                const sl = slotById(s.id);
                const lines = sl ? listingFor(sl) : [];
                return (
                  <div key={s.id} className="space-y-1 p-2" style={{ border: "1px solid #3a2c18" }}>
                    <button type="button" data-testid={`button-listing-${s.id}`} onClick={() => onOpenListing?.(s.id)} className="w-full text-left">
                      <div className="text-xs tracking-[0.12em]">{lines[0] ?? `SUITE ${s.id}`}</div>
                      <div className="text-[11px] text-[#e8cfa0]">{lines[1]}</div>
                      <div className="text-[11px] text-[#c9a46a]">{lines[2]}</div>
                      <div className="text-[11px]">TO OWN ƒ{s.buyPriceFiat.toLocaleString()} (ƒ{Math.round(s.buyPriceFiat / Math.max(1, s.sizeSqM)).toLocaleString()}/SQ M) · RENT ƒ{monthlyRent(s).toLocaleString()}/MONTH · UNFURNISHED · MORTGAGE AVAILABLE</div>
                    </button>
                    <div className="grid grid-cols-3 gap-1">
                      <InlineAction testId={`button-show-${s.id}`} onClick={() => onShowSuite?.(s.id)}>SHOW ME</InlineAction>
                      <InlineAction testId={`button-tour-${s.id}`} onClick={() => onTourSuite?.(s.id)}>TOUR</InlineAction>
                      <InlineAction testId={`button-details-${s.id}`} onClick={() => onOpenListing?.(s.id)}>DETAILS</InlineAction>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
          {panel.type === "forrent" && (() => {
            const s = rentable.find((r) => r.id === panel.slotId);
            return (
              <div className="space-y-2" data-testid="panel-forrent">
                {!s && panel.slotId === ownSlotId ? (
                  <div className="space-y-2">
                    <p className="text-xs">{suiteLabel}</p>
                    <div className="flex items-center gap-2 text-[11px] text-[#e8cfa0]">{ownLogoImage && <img src={ownLogoImage} alt="" className="h-8 w-8 object-cover" />}<span>{(ownSuiteName ?? "YOUR SUITE").toUpperCase()}</span></div>
                    <p className="text-[11px] text-[#a8864f]">YOUR SUITE'S SETTINGS ARE PRIVATE · STEP INSIDE AND USE THIS SIGN, OR TERMINAL LINK › SUITE SETTINGS</p>
                  </div>
                ) : !s ? <p className="text-xs">{suiteLabel ? `YOU ALREADY HOLD ${suiteLabel}` : "THIS SUITE IS TAKEN"}</p> : (
                  <>
                    <div className="space-y-1 text-[11px] leading-4" data-testid="text-listing">
                      {(() => { const sl = slotById(s.id); return sl ? listingFor(sl, aprBps).map((line, i) => <p key={i} className={i === 0 ? "tracking-[0.12em]" : "text-[#e8cfa0]"}>{line}</p>) : null; })()}
                      <p className="text-[#a8864f]">FROM SHADOW SPACE. TAKE IT ON THE SPOT, OR TOUR IT FIRST.</p>
                    </div>
                    {companies.map((c) => <InlineAction key={c.orgId} testId={`button-forrent-company-${c.orgId}`} onClick={() => onBuyForCompany?.(s.id, c.orgId)}>FOR {c.orgName.toUpperCase()} · ƒ{s.buyPriceFiat.toLocaleString()} FROM THE COMPANY ACCOUNT</InlineAction>)}
                    {ownSlotId ? <p className="text-[11px] text-[#a8864f]">YOU HOLD SUITE {ownSlotId} · ONE OF YOUR OWN AT A TIME · THE COMPANY CAN TAKE MORE</p> : <>
                    <InlineAction testId="button-forrent-buy" onClick={() => onBuySuite?.(s.id)}>TO OWN · ƒ{s.buyPriceFiat.toLocaleString()} CASH · NO RENT, EVER</InlineAction>
                    {[12, 24].map((t) => {
                      const down = mortgageDown(s), q = quotePlan(s.buyPriceFiat - down, aprBps ?? 1800, t);
                      return <InlineAction key={t} testId={`button-forrent-mortgage-${t}`} onClick={() => onMortgage?.(s.id, t)}>TO OWN · ƒ{down.toLocaleString()} DOWN · {t} × ƒ{q.installment.toLocaleString()}/MONTH · BANCO OMBRA</InlineAction>;
                    })}
                    <InlineAction testId="button-forrent-rent" onClick={() => onRentSuite?.(s.id, "lease")}>RENT · ƒ{monthlyRent(s).toLocaleString()}/MONTH · FIRST MONTH UP FRONT</InlineAction>
                    </>}
                    <InlineAction testId="button-forrent-tour" onClick={() => onTourSuite?.(s.id)}>TOUR · FREE · AN AGENT LETS YOU IN</InlineAction>
                    <InlineAction testId="button-forrent-show" onClick={() => onShowSuite?.(s.id)}>SHOW ME · MARK IT ON MY MAP</InlineAction>
                  </>
                )}
              </div>
            );
          })()}
          {panel.type === "stairs" && <StairsPanel currentFloorId={currentFloorId} floors={floors} stamina={stamina} onSelectFloor={onSelectFloor} />}
          {panel.type === "lift" && panel.title === "SERVICE ELEVATOR" && <ServicePanel currentFloorId={currentFloorId} floors={floors} basements={basements} onSelectFloor={onSelectFloor} />}
          {panel.type === "lift" && panel.title !== "SERVICE ELEVATOR" && <LiftPanel currentFloorId={currentFloorId} floors={floors} basements={basements} onSelectFloor={onSelectFloor} />}
          {panel.type === "atm" && (
            <AtmPanel cash={cashFiat} bank={bankFiat} debt={debtFiat} plan={plan} planQuotes={planQuotes}
              onDeposit={onDeposit} onWithdraw={onWithdraw} onPayDebt={onPayDebt} onEnrollPlan={onEnrollPlan} onPayInstallment={onPayInstallment} />
          )}
          {panel.type === "vending" && (
            <div className="space-y-2 text-xs">
              <div>AVAILABLE ƒ{fmtFiat(cashFiat)} CASH · ƒ{fmtFiat(bankFiat)} DEBIT</div>
              {VENDING_ITEMS.map((item) => (
                <InlineAction
                  key={item.id}
                  testId={`button-vend-${item.id}`}
                  onClick={() => onBuyVendingItem(item.id, item.price)}
                  disabled={cashFiat + bankFiat < item.price}
                >
                  {item.label.toUpperCase()} · ƒ{item.price}
                </InlineAction>
              ))}
              <InlineAction testId="button-vend-listings" onClick={() => onOpenListings?.()}>SHADOW SPACE · SUITES FOR RENT AND SALE</InlineAction>
              <div className="text-[10px] text-[#a8864f]">FURNITURE AND RADIOS SHIP TO THE CITY WAREHOUSE · B1</div>
            </div>
          )}
          {panel.type === "medicine" && (
            <div className="space-y-2 text-xs" data-testid="panel-medicine">
              <div>AVAILABLE ƒ{fmtFiat(cashFiat)} CASH · ƒ{fmtFiat(bankFiat)} DEBIT</div>
              <InlineAction testId="button-iv" onClick={() => onStartIv?.()} disabled={cashFiat + bankFiat < IV_FIAT}>
                IV DRIP · ƒ{atCost(IV_FIAT)} · HEARTS FULL IN {IV_SECONDS}S
              </InlineAction>
              {MEDICINE.map((m) => (
                <InlineAction key={m.id} testId={`button-med-${m.id}`} onClick={() => onBuyMedicine?.(m.id)} disabled={cashFiat + bankFiat < atMarket(m.price)}>
                  {m.name} · ƒ{atCost(m.price)} · {m.note}
                </InlineAction>
              ))}
            </div>
          )}
          {panel.type === "bank" && bankPanel}
          {panel.type === "street" && <StreetPanel />}
          {panel.type === "dockboard" && <DockBoardPanel />}
          {panel.type === "shop" && (
            <div className="space-y-2 text-xs" data-testid="panel-shop">
              <div>AVAILABLE ƒ{fmtFiat(cashFiat)} CASH · ƒ{fmtFiat(bankFiat)} DEBIT</div>
              {priceFactor !== undefined && priceFactor !== 1 && <div className="text-[10px] tracking-[0.2em]" style={{ color: priceFactor < 1 ? "#82db93" : "#ff9a5a" }}>{priceFactor < 1 ? `CITIZENS LIKE YOU · ${Math.round((1 - priceFactor) * 100)}% OFF` : `CITIZENS DO NOT TRUST YOU · +${Math.round((priceFactor - 1) * 100)}%`}</div>}
              {panel.shop === "Vehicles" && <div className="text-[10px] tracking-[0.2em]" style={{ color: "#a8864f" }}>{nextLineNote()}</div>}
              {tradeFor(panel.shop).stock.filter((it) => onSale(it)).map((it) => {
                const left = it.service ? null : shelfCount?.(panel.shop, it.name, it.price) ?? null;
                return (
                  <InlineAction key={it.name} testId={`button-buy-${it.name.toLowerCase().replace(/\W+/g, "-")}`} onClick={() => onBuyShopItem?.(panel.shop, it.name)} disabled={left === 0}>
                    {hasSprite(shapeOf(it.name).sprite) && <span className="mr-1.5 inline-block align-middle"><ItemSprite sprite={shapeOf(it.name).sprite} width={22} height={18} /></span>}{it.name} · ƒ{Math.max(1, Math.round(it.price * (priceFactor ?? 1))).toLocaleString()} · {it.note}{left === null ? "" : left === 0 ? " · SOLD OUT" : ` · ${left} LEFT`}
                  </InlineAction>
                );
              })}
              {shopExtra?.(panel.shop)}
              {nextDeliveryMin !== undefined && <div className="text-[10px] tracking-[0.2em] text-[#a8864f]">STOCK COMES UP FROM THE B1 DOCK · NEXT DELIVERY IN {nextDeliveryMin} MIN</div>}
            </div>
          )}
          {panel.type === "payphone" && (
            <div className="space-y-2 text-xs leading-5">
              <div data-testid="text-payphone-balance">AVAILABLE ƒ{fmtFiat(cashFiat)} CASH · ƒ{fmtFiat(bankFiat)} DEBIT</div>
              <div>{phonePlan ? "CALLL HOME PLAN · ACTIVE · CALLS FREE" : `NO PLAN · ƒ${PAYPHONE_CALL_FIAT} A CALL, PAID IN CASH`}</div>
              <PhoneDialer phonePlan={!!phonePlan} canPay={!!phonePlan || cashFiat >= PAYPHONE_CALL_FIAT} onDial={(line) => onPlaceCall?.(line) ?? null} />
              {!phonePlan && <div className="text-[#a8864f]">CALLL HOME and PABLO PRIME plans are at reception or terminals.</div>}
            </div>
          )}
        </AsciiFrame>
      )}
    </>
  );
}

/** BANCO OMBRA's machine: deposit or withdraw any amount, clear debt outright, or set up or pay off a plan. */
function AtmPanel({ cash, bank, debt, plan, planQuotes, onDeposit, onWithdraw, onPayDebt, onEnrollPlan, onPayInstallment }: {
  cash: number; bank: number; debt: number; plan: { balance: number; installment: number; missed: number; principal: number; aprBps: number; term: number } | null;
  planQuotes: Array<{ term: number; installment: number; total: number }>;
  onDeposit: (amount?: number) => void; onWithdraw: (amount?: number) => void; onPayDebt: () => void; onEnrollPlan: (term: number) => void; onPayInstallment: (all?: boolean) => void;
}) {
  const [amount, setAmount] = useState("");
  const n = Math.max(0, Math.floor(Number(amount) || 0));
  const chip = { background: "#05060a", color: "#ffb347", border: "1px solid #6b5433" } as const;
  const payoff = plan ? payoffAmount(plan as Parameters<typeof payoffAmount>[0]) : 0;
  return (
    <div className="space-y-2 text-xs">
      <div data-testid="text-atm-balance">CASH ƒ{fmtFiat(cash)} · BANK ƒ{fmtFiat(bank)}</div>
      <div className="flex items-center gap-1">
        <span>ƒ</span>
        <input data-testid="input-atm-amount" inputMode="numeric" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))} placeholder="AMOUNT"
          className="w-24 px-2 py-1 font-mono outline-none" style={{ background: "#000", color: "#ffb347", border: "1px solid #6b5433" }} />
        {[20, 100, 500, 1000].map((v) => <button key={v} type="button" className="px-1.5 py-1" style={chip} onClick={() => setAmount(String(v))}>{v}</button>)}
      </div>
      <div className="grid grid-cols-2 gap-1">
        <InlineAction testId="button-atm-deposit" onClick={() => onDeposit(n || undefined)} disabled={cash <= 0}>{n ? `DEPOSIT ƒ${fmtFiat(Math.min(n, cash))}` : "DEPOSIT ALL"}</InlineAction>
        <InlineAction testId="button-atm-withdraw" onClick={() => onWithdraw(n || undefined)} disabled={bank <= 0}>{n ? `WITHDRAW ƒ${fmtFiat(Math.min(n, bank))}` : "WITHDRAW ALL"}</InlineAction>
      </div>
      {debt > 0 && (
        <InlineAction testId="button-atm-pay-debt" onClick={onPayDebt} disabled={cash + bank <= 0}>
          PAY DEBT NOW ƒ{fmtFiat(debt)} · NO MORE INTEREST
        </InlineAction>
      )}
      {debt > 0 && !plan && (
        <div className="space-y-1" data-testid="panel-plan-offers">
          <div className="opacity-70">OR A PAYMENT PLAN</div>
          {planQuotes.map((q) => (
            <InlineAction key={q.term} testId={`button-plan-${q.term}`} onClick={() => onEnrollPlan(q.term)}>
              {q.term} × ƒ{fmtFiat(q.installment)} · TOTAL ƒ{fmtFiat(q.total)}
            </InlineAction>
          ))}
        </div>
      )}
      {plan && (
        <div className="space-y-1" data-testid="panel-plan">
          <div>PLAN BALANCE ƒ{fmtFiat(plan.balance)} · MISSED {plan.missed}/3</div>
          <InlineAction testId="button-plan-pay" onClick={() => onPayInstallment()} disabled={cash + bank <= 0}>
            PAY INSTALLMENT ƒ{fmtFiat(Math.min(plan.installment, plan.balance))}
          </InlineAction>
          <InlineAction testId="button-plan-payoff" onClick={() => onPayInstallment(true)} disabled={cash + bank < payoff}>
            PAY OFF EARLY ƒ{fmtFiat(payoff)} · SKIP THE REST OF THE INTEREST
          </InlineAction>
        </div>
      )}
    </div>
  );
}

/** Pick a number, the line rings, and whoever answers says their piece. */
function PhoneDialer({ phonePlan, canPay, onDial }: { phonePlan: boolean; canPay: boolean; onDial: (line: PhoneLine) => string | null }) {
  const [heard, setHeard] = useState<{ name: string; text: string } | null>(null);
  return (
    <div className="space-y-1">
      {heard && <div data-testid="text-payphone-answer" className="border-l-2 border-[#16c6e0] pl-2 text-[#cfefff]">{heard.name}: “{heard.text}”</div>}
      {PHONEBOOK.map((line) => (
        <InlineAction key={line.id} testId={`button-call-${line.id}`} disabled={!canPay} onClick={() => { const t = onDial(line); if (t) setHeard({ name: line.name, text: t }); }}>
          {line.number} · {line.name}{phonePlan ? "" : ` · ƒ${PAYPHONE_CALL_FIAT}`}
        </InlineAction>
      ))}
      <div className="text-[10px] text-[#a8864f]">CALLING ANOTHER PLAYER COMES WITH PROXIMITY COMMS.</div>
    </div>
  );
}

/** The street doors: the city outside is on lockdown (shelter in place). The player can name their own city. */
/** The dock board on B1 (user, Dec 17): the trucks that came in, the ones at the dock and the ones due. */
function DockBoardPanel() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 5000); return () => window.clearInterval(t); }, []);
  const hm = (t: number) => new Date(t).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  const color = { GONE: "#7a6a50", "AT THE DOCK": "#52ff8a", DUE: "#ffb347" } as const;
  return (
    <div className="space-y-1 font-mono text-[11px]" data-testid="panel-dockboard">
      <div className="tracking-[0.2em] text-[#e8cfa0]">{trucksToday(now)} IN TODAY · ENTRY BY PERMIT ONLY</div>
      {dockBoard(now).map((r, i) => (
        <div key={i} className="flex justify-between gap-2" style={{ color: color[r.status] }}>
          <span className="w-16 shrink-0">{hm(r.time)}</span>
          <span className="min-w-0 flex-1 truncate">{r.carrier} · {r.cargo} · {r.from}</span>
          <span className="shrink-0">BAY {r.bay} · {r.status}</span>
        </div>
      ))}
    </div>
  );
}

function StreetPanel() {
  const [city, setCity] = useState(cityName());
  const [draft, setDraft] = useState("");
  return (
    <div className="space-y-2 font-mono text-xs" data-testid="panel-street">
      {lockdownLines(city).map((l, i) => <p key={i} style={{ color: i === 0 ? "#ff6b5a" : "#e8cfa0" }} className={i === 0 ? "tracking-[0.2em]" : ""}>{l}</p>)}
      <div className="flex gap-1">
        <input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="NOT YOUR CITY? TYPE IT" className="min-w-0 flex-1 px-2 py-1 uppercase" style={{ background: "#05060a", border: "1px solid #6b5433", color: "#ffb347" }} />
        <button type="button" className="px-2" style={{ background: "#05060a", border: "1px solid #6b5433", color: "#ffb347" }} onClick={() => { const v = draft.trim(); if (!v) return; try { localStorage.setItem(CITY_KEY, v); } catch { /* private mode */ } setCity(v.toUpperCase()); setDraft(""); }}>SET</button>
      </div>
    </div>
  );
}

/** ORIGINAL PAINT's floor: which classic line comes next (data/releases.ts). */
function nextLineNote(): string {
  const q = quarterOf();
  const next = RIDE_LINES.find((l) => l.from > q);
  return next ? `NEW LINES EVERY QUARTER · NEXT: ${next.label} (${next.year}) IN ${quarterLabel(next.from)} · OLDER LINES ONLY ON SECONDHAND` : "THE LAST CLASSIC LINE IS ON THE FLOOR · OLDER LINES ONLY ON SECONDHAND";
}
