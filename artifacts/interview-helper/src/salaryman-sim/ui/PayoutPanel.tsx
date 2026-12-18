import { useState } from "react";
import { askable, csvUrl, MIN_PAYOUT, type EarnedByOrg, type Payout } from "../data/payouts";
import { usd } from "../data/fiat-ledger";

/** TERMINAL LINK > MONEY: ask the org you worked for to pay out what you earned; owners see and settle what they owe. */
export function PayoutPanel({ spendEarned, onSpendEarned, held, earned, mine, toPay, onRequest, onDecide }: {
  spendEarned: boolean; onSpendEarned: (on: boolean) => void; held: number; earned: EarnedByOrg; mine: Payout[]; toPay: Payout[];
  onRequest: (orgId: number, amount: number, earned: number) => void;
  onDecide: (id: number, step: "paid" | "declined") => void;
}) {
  const [amt, setAmt] = useState<Record<string, string>>({});
  const amber = "#ffb347";
  const btn = { background: "#05060a", color: amber, border: "1px solid #6b5433", fontSize: 10, padding: "6px 8px", minHeight: 32 } as const;
  const orgs = Object.entries(earned).filter(([, v]) => v.earned > 0);
  const open = toPay.filter((p) => p.status === "requested");
  return (
    <div className="space-y-2" data-testid="panel-payouts" style={{ color: amber }}>
      <div className="text-[11px] tracking-[0.14em]">EARNED ƒ</div>
      <div className="grid grid-cols-2 gap-1" data-testid="section-spend-earned">
        {([[false, "PROTECTED"], [true, "SPEND IN THE TOWER"]] as const).map(([v, label]) => (
          <button key={label} type="button" style={{ ...btn, background: spendEarned === v ? "#2a1d08" : "#05060a", border: `1px solid ${spendEarned === v ? amber : "#6b5433"}` }} onClick={() => onSpendEarned(v)} data-testid={`button-earned-${v ? "spend" : "protect"}`}>{spendEarned === v ? "● " : ""}{label}</button>
        ))}
      </div>
      <p className="text-[9px] leading-4" style={{ color: "#8a7350" }}>{spendEarned ? "PURCHASES MAY USE WHAT YOU EARNED BEFORE GOING ON DEBT. WHAT YOU SPEND CAN'T BE CASHED OUT." : "PURCHASES NEVER TOUCH WHAT YOU EARNED: THEY GO ON BANCO OMBRA DEBT FIRST."}</p>
      <div className="text-[11px] tracking-[0.14em]">REQUEST A PAYOUT</div>
      <p className="text-[9px] leading-4" style={{ color: "#8a7350" }}>{`YOUR PAY LANDS IN ƒ FIRST: SPEND IT IN THE TOWER, OR ASK THE ORG YOU EARNED IT WITH TO PAY OUT WHAT IS LEFT, THROUGH ITS OWN PAYROLL (A 1099 IN THE US, LOCAL FORMS ELSEWHERE). AT LEAST ƒ${MIN_PAYOUT.toLocaleString()}. PAID ƒ LEAVES YOUR BANCO OMBRA ACCOUNT.`}</p>
      {orgs.length ? orgs.map(([id, v]) => {
        const left = askable(earned, mine, Number(id), held);
        const want = Math.min(left, Math.floor(Number(amt[id] ?? left) || 0));
        return (
          <div key={id} className="flex items-center gap-2 text-[10px]" data-testid={`payout-org-${id}`}>
            <span className="flex-1">{`${v.name.toUpperCase()} · ƒ${left.toLocaleString()} LEFT TO ASK`}</span>
            <input value={amt[id] ?? String(left)} onChange={(e) => setAmt((a) => ({ ...a, [id]: e.target.value.replace(/[^0-9]/g, "") }))} inputMode="numeric" style={{ width: 70, background: "#05060a", color: amber, border: "1px solid #6b5433", fontSize: 10, padding: 4 }} />
            <button type="button" style={btn} disabled={want < MIN_PAYOUT} onClick={() => onRequest(Number(id), want, Math.floor(v.earned))} data-testid={`button-payout-${id}`}>{`ASK · ${usd(want)}`}</button>
          </div>
        );
      }) : <p className="text-[10px]" style={{ color: "#8a7350" }}>NOTHING EARNED WITH A REAL ORG YET. WORK AS ONE OF YOUR ORGS (WHO ARE YOU WITH?) AND YOUR PAY IS KEPT BY ORG.</p>}
      {mine.length > 0 && (<>
        <div className="text-[11px] tracking-[0.14em] pt-1">YOUR REQUESTS</div>
        {mine.slice(0, 8).map((p) => <div key={p.id} className="text-[10px]">{`${p.orgName.toUpperCase()} · ƒ${p.amount.toLocaleString()} ${usd(p.amount)} · ${p.status.toUpperCase()}`}</div>)}
      </>)}
      {toPay.length > 0 && (<>
        <div className="text-[11px] tracking-[0.14em] pt-1">YOUR PAYROLL · {open.length} OPEN</div>
        {toPay.slice(0, 12).map((p) => (
          <div key={p.id} className="flex items-center gap-2 text-[10px]" data-testid={`payroll-${p.id}`}>
            <span className="flex-1">{`${p.userName} · ${p.orgName.toUpperCase()} · ƒ${p.amount.toLocaleString()} ${usd(p.amount)} · ${p.status.toUpperCase()}`}</span>
            {p.status === "requested" && <><button type="button" style={btn} onClick={() => onDecide(p.id, "paid")}>MARK PAID</button><button type="button" style={btn} onClick={() => onDecide(p.id, "declined")}>DECLINE</button></>}
          </div>
        ))}
        <a href={csvUrl()} style={{ ...btn, display: "inline-block", textDecoration: "none" }} data-testid="link-payout-csv">EXPORT FOR PAYROLL (CSV)</a>
      </>)}
    </div>
  );
}
