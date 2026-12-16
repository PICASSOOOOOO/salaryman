import { useState } from "react";
import { cardOffer, cardRoom, COLLATERAL_VALUE, loanLimit, SECURED_DEPOSITS, securedApr, type Card } from "../data/banking";
import { PLAN_TERMS, quotePlan, type Plan } from "../data/debt";

/** Banco Ombra's teller: loans with or without collateral, credit cards, and the cash machine for everyday banking. */
export function BankPanel({ credit, aprBps, cash, bag, pledged, plan, card, onLoan, onApplyCard, onSecuredCard, onPayCard, onTeller }: {
  credit: number; aprBps: number; cash: number; bag: readonly string[]; pledged: readonly string[]; plan: Plan | null; card: Card | null;
  onLoan: (amount: number, term: number, items: string[]) => void; onApplyCard: () => void; onSecuredCard: (deposit: number) => void; onPayCard: () => void; onTeller: () => void;
}) {
  const [view, setView] = useState<"home" | "loan" | "card">("home");
  const [pick, setPick] = useState<string[]>([]);
  const [term, setTerm] = useState<number>(PLAN_TERMS[1]);
  const valuables = bag.filter((b) => COLLATERAL_VALUE[b]);
  const pv = pick.reduce((s, n) => s + (COLLATERAL_VALUE[n] ?? 0), 0);
  const limit = loanLimit(credit, pv);
  const apr = securedApr(aprBps, pv);
  const btn = "w-full px-3 py-2 text-left tracking-[0.12em]";
  const st = (on = true) => ({ background: "#05060a", border: `1px solid ${on ? "#6b5433" : "#2a2218"}`, color: on ? "#ffb347" : "#6b5a40" });
  const row = "flex justify-between";
  return (
    <div className="space-y-2 font-mono text-xs" data-testid="panel-bank">
      <div className={row}><span>CREDIT SCORE</span><span style={{ color: credit >= 680 ? "#82db93" : credit >= 600 ? "#ffb347" : "#ff6b5a" }}>{Math.round(credit)}</span></div>
      <div className={row}><span>APR AT YOUR SCORE</span><span>{(aprBps / 100).toFixed(1)}%</span></div>
      {view === "home" && (
        <>
          <button type="button" className={btn} style={st()} onClick={onTeller} data-testid="button-bank-teller">DEPOSIT · WITHDRAW · PAY DEBT</button>
          <button type="button" className={btn} style={st()} onClick={() => setView("loan")} data-testid="button-bank-loan">A LOAN {plan ? "· YOU HAVE ONE OPEN" : ""}</button>
          <button type="button" className={btn} style={st()} onClick={() => setView("card")} data-testid="button-bank-card">BANCO OMBRA CARD {card ? `· ƒ${card.balance.toFixed(2)} OF ƒ${card.limit}` : ""}</button>
          <div className="leading-4 text-[#a8864f]">PAY ON TIME AND YOUR SCORE CLIMBS: +3 EVERY LOAN PAYMENT, +25 WHEN IT IS PAID OFF, +5 EACH TIME YOU CLEAR THE CARD.</div>
        </>
      )}
      {view === "loan" && (
        <>
          {plan ? <div className="text-[#ff6b5a]">ONE LOAN OR PLAN AT A TIME. PAY THE OPEN ONE FIRST (THE CASH MACHINE TAKES PAYMENTS).</div> : (
            <>
              <div className="text-[10px] tracking-[0.3em] text-[#a8864f]">COLLATERAL · THE BANK HOLDS IT UNTIL YOU PAY</div>
              {valuables.length === 0 && <div className="text-[#a8864f]">NOTHING TO PLEDGE. GOLD, WATCHES AND VALUABLES FROM THE SHOPS COUNT.</div>}
              {valuables.map((v, i) => {
                const on = pick.includes(v) && pick.indexOf(v) === pick.lastIndexOf(v) ? pick.includes(v) : pick.includes(v);
                return <button key={`${v}-${i}`} type="button" className={btn} style={{ ...st(), borderColor: on ? "#82db93" : "#6b5433" }} onClick={() => setPick((p) => (p.includes(v) ? p.filter((x) => x !== v) : [...p, v]))}>{on ? "■" : "□"} {v} · ƒ{COLLATERAL_VALUE[v]}</button>;
              })}
              <div className={row}><span>YOU CAN BORROW</span><span style={{ color: limit > 0 ? "#82db93" : "#ff6b5a" }}>ƒ{limit.toLocaleString()}</span></div>
              <div className={row}><span>APR</span><span>{(apr / 100).toFixed(1)}%{pv > 0 ? " · SECURED" : ""}</span></div>
              <div className="flex gap-1">{PLAN_TERMS.map((t) => <button key={t} type="button" className="flex-1 py-1" style={{ ...st(), borderColor: term === t ? "#ffb347" : "#3a2c18" }} onClick={() => setTerm(t)}>{t} PAYMENTS</button>)}</div>
              {limit <= 0 && <div className="text-[#ff6b5a]">NO LOAN BELOW CREDIT 600 WITHOUT COLLATERAL. A SECURED CARD BUILDS IT UP.</div>}
              {[100, 500, 1000, 5000, limit].filter((a, i, all) => a > 0 && a <= limit && all.indexOf(a) === i).map((a) => {
                const q = quotePlan(a, apr, term);
                return <button key={a} type="button" data-testid={`button-loan-${a}`} className={btn} style={st()} onClick={() => { onLoan(a, term, pick); setPick([]); }}>BORROW ƒ{a.toLocaleString()} · {term} × ƒ{q.installment} HOURLY · TOTAL ƒ{q.total.toLocaleString()}</button>;
              })}
            </>
          )}
          {pledged.length > 0 && <div className="text-[#a8864f]">HELD BY THE BANK: {pledged.join(", ")}</div>}
          <button type="button" className={btn} style={st()} onClick={() => setView("home")}>BACK</button>
        </>
      )}
      {view === "card" && (
        <>
          {card ? (
            <>
              <div className={row}><span>{card.secured ? "SECURED CARD" : "BANCO OMBRA CARD"}</span><span>ƒ{card.balance.toFixed(2)} / ƒ{card.limit}</span></div>
              <div className={row}><span>ROOM TO SPEND</span><span>ƒ{cardRoom(card).toFixed(2)}</span></div>
              <div className="leading-4 text-[#a8864f]">THE CARD PAYS WHEN YOUR CASH RUNS SHORT. UNPAID BALANCES GROW 1.5% AN HOUR. KEEP IT UNDER 80%.</div>
              <button type="button" className={btn} style={st(card.balance > 0)} disabled={card.balance <= 0} onClick={onPayCard} data-testid="button-card-pay">PAY IT OFF · ƒ{card.balance.toFixed(2)}</button>
            </>
          ) : (
            <>
              {cardOffer(credit) > 0
                ? <button type="button" className={btn} style={st()} onClick={onApplyCard} data-testid="button-card-apply">APPLY · LIMIT ƒ{cardOffer(credit).toLocaleString()}</button>
                : <div className="text-[#a8864f]">A CARD NEEDS CREDIT 620. A SECURED CARD NEEDS ONLY A DEPOSIT, AND BUILDS YOUR SCORE.</div>}
              {SECURED_DEPOSITS.map((d) => <button key={d} type="button" className={btn} style={st(cash >= d)} disabled={cash < d} onClick={() => onSecuredCard(d)} data-testid={`button-card-secured-${d}`}>SECURED CARD · DEPOSIT ƒ{d} · LIMIT ƒ{d}</button>)}
            </>
          )}
          <button type="button" className={btn} style={st()} onClick={() => setView("home")}>BACK</button>
        </>
      )}
    </div>
  );
}
