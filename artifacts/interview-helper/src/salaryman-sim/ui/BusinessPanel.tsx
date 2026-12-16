import { ROSTER, buildUnits } from "../data/roster";
import { dayOf, macro, pabloBooks } from "../data/pablo-corp";
import { fmtFiat } from "../data/economy";
import { Icon } from "./TerminalLink";

const UNITS = buildUnits().length;

function Row({ icon, value, tone = "#ffb347", testId }: { icon: JSX.Element; value: string; tone?: string; testId?: string }) {
  return (
    <div data-testid={testId} className="flex items-center gap-2 border border-[#6b5433] px-2 py-2 font-mono text-sm" style={{ background: "#05060a", color: tone }}>
      <span className="shrink-0">{icon}</span>
      <span className="truncate">{value}</span>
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
        <Row testId="biz-people" icon={Icon.people} value={`${ROSTER.length}`} />
        <Row testId="biz-units" icon={Icon.floor} value={`${UNITS}`} />
        <Row testId="biz-revenue" icon={Icon.cash} value={`ƒ${fmtFiat(b.totalRevenue)}`} />
        <Row testId="biz-costs" icon={Icon.debt} value={`ƒ${fmtFiat(b.totalCosts)}`} tone="#ff5fa2" />
        <Row testId="biz-profit" icon={Icon.worth} value={`ƒ${fmtFiat(b.netProfit)}`} tone={b.netProfit >= 0 ? "#82db93" : "#ff5fa2"} />
        <Row testId="biz-margin" icon={Icon.percent} value={`${Math.round(b.margin * 100)}`} />
        <Row testId="biz-btc" icon={Icon.coin} value={`ƒ${fmtFiat(m.btcFiat)}`} />
        <Row testId="biz-prices" icon={Icon.tag} value={`${m.priceIndex.toFixed(2)}`} />
      </div>
    </div>
  );
}
