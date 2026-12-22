import type React from "react";
import { ROSTER, buildUnits } from "../data/roster";
import { dayOf, macro, pabloBooks } from "../data/pablo-corp";
import { fmtFiat } from "../data/economy";
import { Icon } from "./TerminalLink";

const UNITS = buildUnits().length;

/** Short money: ƒ40.5K, ƒ1.2M, so nothing gets cut off. */
const short = (v: number) => { const a = Math.abs(v), s = v < 0 ? "−" : ""; return a >= 1e6 ? `${s}${(a / 1e6).toFixed(1)}M` : a >= 1e4 ? `${s}${(a / 1e3).toFixed(1)}K` : `${s}${fmtFiat(a)}`; };

/** A tile: the icon and number, with a plain word underneath so anyone can read it. */
function Row({ icon, value, label, tone = "#ffb347", testId }: { icon: React.ReactElement; value: string; label: string; tone?: string; testId?: string }) {
  return (
    <div data-testid={testId} className="border border-[#6b5433] px-2 py-1.5 font-mono" style={{ background: "#05060a", color: tone }}>
      <div className="flex items-center gap-2 text-sm"><span className="shrink-0">{icon}</span><span className="truncate">{value}</span></div>
      <div className="mt-0.5 truncate text-[9px] tracking-[0.18em] text-[#a8864f]">{label}</div>
    </div>
  );
}

/** The fictitious business view. Picasso is the real business and PABLO CORP at once: what it books, who works for it. */
export function BusinessPanel({ orgName, compact = false }: { orgName: string; compact?: boolean }) {
  const day = dayOf(Date.now());
  const b = pabloBooks(day);
  const m = macro(Date.now());
  return (
    <div data-testid="panel-business" className="space-y-2">
      {!compact && <div className="flex items-center gap-2 font-mono text-xs tracking-[0.25em]">{Icon.org}<span>{orgName.toUpperCase()} · PABLO CORP</span></div>}
      <div className="grid grid-cols-2 gap-1.5">
        <Row testId="biz-people" icon={Icon.people} value={`${ROSTER.length}`} label="STAFF" />
        <Row testId="biz-units" icon={Icon.floor} value={`${UNITS}`} label="SHOPS & CREWS" />
        <Row testId="biz-revenue" icon={Icon.cash} value={`ƒ${short(b.totalRevenue)}`} label="TAKEN IN TODAY" />
        <Row testId="biz-costs" icon={Icon.debt} value={`ƒ${short(b.totalCosts)}`} label="PAID OUT TODAY" tone="#ff5fa2" />
        <Row testId="biz-profit" icon={Icon.worth} value={`ƒ${short(b.netProfit)}`} label="PROFIT TODAY" tone={b.netProfit >= 0 ? "#82db93" : "#ff5fa2"} />
        <Row testId="biz-margin" icon={Icon.percent} value={`${Math.round(b.margin * 100)}%`} label="PROFIT MARGIN" />
        <Row testId="biz-patrons" icon={Icon.people} value={`ƒ${short(b.revenue.patrons)}`} label="FROM PATRONS" />
        <Row testId="biz-fees" icon={Icon.coin} value={`ƒ${short(b.revenue.bankFees)}`} label="BANK FEES" />
        <Row testId="biz-agents" icon={Icon.coin} value={`ƒ${short(b.revenue.agents)}`} label="FROM SHOP AGENTS" />
        <Row testId="biz-btc" icon={Icon.coin} value={`ƒ${short(m.btcFiat)}`} label="1 BITCOIN IN ƒ" />
        <Row testId="biz-prices" icon={Icon.tag} value={`×${m.priceIndex.toFixed(2)}`} label="PRICE LEVEL" />
      </div>
    </div>
  );
}
