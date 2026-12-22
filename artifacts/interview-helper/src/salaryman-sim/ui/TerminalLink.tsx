import { shapeOf } from "../data/item-shapes";
import { hasSprite, ItemSprite } from "./ItemSprite";
import { usd, withdrawable, CASH_OUT_OPEN } from "../data/fiat-ledger";
import type { ReactNode } from "react";
import { fmtFiat } from "../data/economy";
import { CORE, CORE_X1, CORE_Y1 } from "../data/core";

const amber = "#ffb347";
const dim = "#6b5433";

export type Status = {
  /** ƒ taken in by source (EARNED, HOUSE, DEV TOKENS), for the real-money lines */
  ledger?: { earned: number; house: number; devTokens: number; bonus?: number; hustle?: number };
  stamina: number; // quarter hearts
  cash: number;
  bank: number;
  debt: number;
  netWorth: number;
  time: string;
  floor: string;
  org: string | null;
  job: string | null;
  voucherDays: number | null;
  creditScore: number;
  /** Gold held, in troy ounces. */
  goldOz?: number;
  level: number;
  faction: string;
  race: string;
};

export type Dot = { x: number; y: number; kind: "you" | "npc" | "human" };

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Small original line icons, so the terminal reads at a glance without words. */
export const Icon = {
  heart: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.4A4 4 0 0 1 19 10c0 5.600-7 10-7 10z" /></svg>,
  cash: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><rect x="3" y="7" width="18" height="10" rx="1.5" /><circle cx="12" cy="12" r="2.4" /><path d="M6 10v4M18 10v4" /></svg>,
  bank: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><path d="M3 9l9-5 9 5M5 9v8M9.500 9v8M14.500 9v8M19 9v8M3 20h18" /></svg>,
  debt: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><circle cx="12" cy="12" r="8" /><path d="M8 12h8" /></svg>,
  worth: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><path d="M4 18l5-6 4 3 7-9" /><path d="M4 20h16" /></svg>,
  clock: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><circle cx="12" cy="12" r="8" /><path d="M12 7v5l3 2" /></svg>,
  floor: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><path d="M4 20V8l8-4 8 4v12" /><path d="M4 14h16M4 20h16" /></svg>,
  org: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><rect x="4" y="4" width="16" height="16" rx="1" /><path d="M8 8h2M14 8h2M8 12h2M14 12h2M10 20v-4h4v4" /></svg>,
  job: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><rect x="3" y="8" width="18" height="12" rx="1.5" /><path d="M9 8V5h6v3M3 13h18" /></svg>,
  bed: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5" /><circle cx="7" cy="11" r="1.6" /></svg>,
  sound: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><path d="M4 10v4h4l5 4V6l-5 4zM16.500 9a4 4 0 0 1 0 6" /></svg>,
  mute: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><path d="M4 10v4h4l5 4V6l-5 4zM17 9l4 6M21 9l-4 6" /></svg>,
  paint: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><path d="M12 4c5 0 8 3 8 7 0 3-2 3-4 3-2 0-2 2-1 3 1 2-1 3-3 3-5 0-8-3-8-8s3-8 8-8z" /><circle cx="8" cy="10" r="1" /><circle cx="12" cy="8" r="1" /><circle cx="16" cy="10" r="1" /></svg>,
  gear: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><circle cx="12" cy="12" r="3" /><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.600 5.600l2.100 2.100M16.300 16.300l2.100 2.100M5.600 18.400l2.100-2.100M16.300 7.700l2.100-2.100" /></svg>,
  people: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><circle cx="9" cy="8" r="3" /><path d="M3 19c0-3.500 3-5.500 6-5.500s6 2 6 5.500M16 6a3 3 0 0 1 0 5.500M18 14c2 .8 3 2.500 3 5" /></svg>,
  percent: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><path d="M5 19L19 5" /><circle cx="7" cy="7" r="2" /><circle cx="17" cy="17" r="2" /></svg>,
  coin: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><circle cx="12" cy="12" r="8" /><path d="M9.500 9.500h4a1.500 1.500 0 0 1 0 3h-3a1.500 1.500 0 0 0 0 3h4M12 7.500v9" /></svg>,
  tag: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><path d="M3 12V4h8l10 10-8 8z" /><circle cx="7.500" cy="8.500" r="1.200" /></svg>,
  play: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><path d="M8 5l11 7-11 7z" /></svg>,
  reset: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><path d="M4 12a8 8 0 1 0 3-6.200M4 4v4h4" /></svg>,
  exit: <svg viewBox="0 0 24 24" width="22" height="22" {...stroke}><path d="M10 4H5v16h5M14 8l4 4-4 4M18 12H9" /></svg>,
  link: <svg viewBox="0 0 24 24" width="26" height="26" {...stroke}><rect x="3" y="5" width="18" height="12" rx="1.5" /><path d="M8 20h8M12 17v3" /><path d="M8 11l2.500 2L8 15M13 15h3" /></svg>,
  bottle: <svg viewBox="0 0 24 24" width="30" height="30" {...stroke}><path d="M10 3h4v3l1.500 2.500V20a1 1 0 0 1-1 1h-5a1 1 0 0 1-1-1V8.500L10 6zM8.500 13h7" /></svg>,
  empty: <svg viewBox="0 0 24 24" width="26" height="26" {...stroke} strokeDasharray="2 3"><circle cx="12" cy="12" r="7" /></svg>,
  purse: <svg viewBox="0 0 24 24" width="28" height="28" {...stroke}><path d="M5 10h14l1 10H4zM8.500 10V8a3.500 3.500 0 0 1 7 0v2" /></svg>,
  case: <svg viewBox="0 0 24 24" width="28" height="28" {...stroke}><rect x="3" y="8" width="18" height="12" rx="1.500" /><path d="M9 8V5h6v3" /></svg>,
};

export function pocketIcon(item: string | null): ReactNode {
  // the same pixel-art picture as in the SUITCASE and at the counters
  const art = item ? shapeOf(item).sprite : "";
  if (art && hasSprite(art)) return <ItemSprite sprite={art} width={26} height={26} />;
  const n = (item ?? "").toLowerCase();
  if (!n) return Icon.empty;
  if (n.includes("bottle") || n.includes("water")) return Icon.bottle;
  if (n.includes("purse")) return Icon.purse;
  if (n.includes("case") || n.includes("bag")) return Icon.case;
  return Icon.cash;
}

function Tile({ icon, value, tone = amber, testId }: { icon: ReactNode; value: ReactNode; tone?: string; testId?: string }) {
  return (
    <div data-testid={testId} className="flex items-center gap-2 border px-2 py-2 font-mono text-sm" style={{ borderColor: dim, background: "#05060a", color: tone }}>
      <span className="shrink-0">{icon}</span>
      <span className="min-w-0 truncate">{value}</span>
    </div>
  );
}

function Hearts({ quarters }: { quarters: number }) {
  return (
    <span aria-label="stamina" className="tracking-[0.1em]">
      {Array.from({ length: 5 }, (_, i) => {
        const fill = Math.max(0, Math.min(4, quarters - i * 4)) * 25;
        return (
          <span key={i} className="relative inline-block" style={{ color: "#59452d" }}>
            ♥<span className="absolute inset-y-0 left-0 overflow-hidden whitespace-nowrap" style={{ width: `${fill}%`, color: amber }}>♥</span>
          </span>
        );
      })}
    </span>
  );
}

/** Everything a terminal would tell you, as icons and numbers. The same board drops down from the fiat bar. */
const SMALL = { width: 13, height: 13 } as const;
function Row({ label, value, tone = amber, testId }: { label: string; value: ReactNode; tone?: string; testId?: string }) {
  return (
    <div data-testid={testId} className="flex items-baseline justify-between gap-3 py-[2px]" style={{ borderBottom: "1px solid #17120c" }}>
      <span className="text-[9px] tracking-[0.2em]" style={{ color: "#7a6646" }}>{label}</span>
      <span className="min-w-0 truncate text-right text-[11px] tracking-normal" style={{ color: tone }}>{value}</span>
    </div>
  );
}
function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="mb-2 last:mb-0">
      <div className="mb-0.5 text-[8px] tracking-[0.32em]" style={{ color: "#5d4a2c" }}>{title}</div>
      {children}
    </div>
  );
}
void SMALL;

/** Everything a terminal would tell you, in fine print. The same sheet drops down from the fiat bar. */
export function StatusBoard({ s, compact }: { s: Status; compact?: boolean }) {
  const worthTone = s.netWorth < 0 ? "#ff5fa2" : amber;
  const credit = s.creditScore;
  const creditTone = credit >= 740 ? "#7ee2a0" : credit >= 620 ? amber : "#ff5fa2";
  return (
    <div data-testid="status-board" className="font-mono">
      <Group title="MONEY">
        <Row testId="status-cash" label="CASH" value={<>ƒ{fmtFiat(s.cash)} <span style={{ color: "#7ee2a0" }}>{usd(s.cash)}</span></>} />
        <Row testId="status-bank" label="SAVINGS" value={<>ƒ{fmtFiat(s.bank)} <span style={{ color: "#7ee2a0" }}>{usd(s.bank)}</span></>} />
        <Row testId="status-gold" label="GOLD" value={`${(s.goldOz ?? 0).toFixed(2)} OZ`} />
        <Row testId="status-worth" label="NET WORTH" value={<>ƒ{fmtFiat(s.netWorth)} <span style={{ color: "#7ee2a0" }}>{usd(s.netWorth)}</span></>} tone={worthTone} />
        <Row testId="status-debt" label="DEBT" value={s.debt > 0 ? `ƒ${fmtFiat(s.debt)}` : "NONE"} tone={s.debt > 0 ? "#ff5fa2" : "#8a7350"} />
        <Row testId="status-credit" label="CREDIT SCORE" value={String(credit)} tone={creditTone} />
      </Group>
      {!compact && (
        <Group title="REAL MONEY · ƒ1,000 = $1">
          <Row testId="status-plan-bonus" label="PLAN BONUS · IN-GAME ONLY" value={<>ƒ{fmtFiat(s.ledger?.bonus ?? 0)}</>} />
          <Row testId="status-hustle" label="HUSTLE · IN-GAME ONLY" value={<>ƒ{fmtFiat(s.ledger?.hustle ?? 0)}</>} />
          <Row testId="status-dev-in" label="DEV TOKENS IN" value={<>ƒ{fmtFiat(s.ledger?.devTokens ?? 0)} <span style={{ color: "#7ee2a0" }}>{usd(s.ledger?.devTokens ?? 0)}</span></>} />
          <Row testId="status-withdrawable" label="WITHDRAWABLE" value={(() => { const w = withdrawable({ earned: 0, house: 0, bonus: 0, hustle: 0, ...(s.ledger ?? {}), devTokens: s.ledger?.devTokens ?? 0 }, Math.max(0, s.cash + s.bank)); return <>ƒ{fmtFiat(w)} <span style={{ color: "#7ee2a0" }}>{usd(w)}</span></>; })()} />
          <Row testId="status-cashout" label="CASH-OUT" value={CASH_OUT_OPEN ? "THROUGH YOUR EMPLOYER" : "NOT OPEN YET"} tone="#8a7350" />
          <div className="pt-1 text-[9px] leading-4" style={{ color: "#7a6646" }}>ONLY ƒ YOU EARNED WORKING FOR A REAL ORG CAN LEAVE AS REAL MONEY, PAID BY THAT ORG THROUGH ITS OWN PAYROLL (1099 OR LOCAL FORMS). GRANTS AND HOUSE ƒ STAY IN THE GAME.</div>
        </Group>
      )}
      <Group title="STANDING">
        <Row testId="status-org" label="COMPANY" value={s.org ?? "—"} />
        <Row testId="status-job" label="TITLE" value={s.job ?? "—"} />
        <Row testId="status-level" label="LEVEL" value={String(s.level)} />
        <Row testId="status-faction" label="FACTION" value={s.faction} />
        <Row testId="status-race" label="RACE" value={s.race} />
      </Group>
      {!compact && (
        <Group title="NOW">
          <Row label="STAMINA" value={<Hearts quarters={s.stamina} />} />
          <Row label="TIME" value={s.time} />
          <Row label="FLOOR" value={s.floor} />
          <Row label="HOSTEL VOUCHER" value={s.voucherDays === null ? "—" : `${s.voucherDays} DAYS`} />
        </Group>
      )}
    </div>
  );
}

/** Black, bordered floor map that stays centered on you; everyone on the floor shows live. */
export function MiniMap({ dots, floorW, floorH, floorLabel }: { dots: readonly Dot[]; floorW: number; floorH: number; floorLabel: string }) {
  const me = dots.find((d) => d.kind === "you") ?? { x: floorW / 2, y: floorH / 2, kind: "you" as const };
  const VW = 84;
  const VH = 52;
  const x0 = me.x - VW / 2;
  const y0 = me.y - VH / 2;
  const R = 1.6;
  return (
    <div data-testid="minimap" className="pointer-events-none border font-mono" style={{ borderColor: amber, background: "#000", padding: 3 }}>
      <svg viewBox={`${x0} ${y0} ${VW} ${VH}`} width="132" height="82" style={{ background: "#000", display: "block" }} role="img" aria-label="Floor map">
        <rect x="0" y="0" width={floorW} height={floorH} fill="#05070b" stroke="#3a2a10" strokeWidth="0.8" />
        <rect x={CORE.west.back} y={CORE.y0} width={CORE_X1 - CORE.west.back} height={CORE_Y1 - CORE.y0} fill="#0b1a20" stroke="#16c6e0" strokeOpacity="0.5" strokeWidth="0.5" />
        <path d={`M${CORE.west.back} 0V${floorH}M${CORE.east.back} 0V${floorH}`} stroke="#6b5433" strokeWidth="0.5" />
        {dots.filter((d) => d.kind !== "you").map((d, i) => <circle key={i} cx={d.x} cy={d.y} r={R * 0.8} fill={d.kind === "human" ? "#ff2fd0" : "#16e6ff"} />)}
        <circle cx={me.x} cy={me.y} r={R * 1.3} fill="#fff"><animate attributeName="opacity" values="1;0.4;1" dur="1.4s" repeatCount="indefinite" /></circle>
      </svg>
      <div className="mt-0.5 flex justify-between px-0.5 text-[10px] tracking-[0.2em]" style={{ color: amber }}><span>{floorLabel}</span><span style={{ color: "#ff2fd0" }}>●<span style={{ color: "#16e6ff" }}>●</span></span></div>
    </div>
  );
}
