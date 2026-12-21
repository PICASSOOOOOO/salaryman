// COMPANY (user, Dec 21): the chain of command of each org you belong to. The org owner is CEO; each rank sets the
// people below it, only to ranks below its own. MANAGER and up hand out the company's offices.
import { useEffect, useState } from "react";

const amber = "#f2b84b";
const base = () => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
type Person = { pick: string; name: string; rank: number; me: boolean };
type Ranks = { names: string[]; myRank: number; people: Person[] };

type Account = { balance: number; canSpend: boolean; ledger: Array<{ name: string; amount: number; note: string }> };
const ƒ = (n: number) => `ƒ${Math.round(n).toLocaleString("en-US")}`;

export type CompanySuite = { slotId: string; orgId: number; canRun: boolean; canGive: boolean };
export function CompanyPanel({ orgs, onClose, onNote, bank, takeFromBank, giveToBank, suites = [], activeSlot, onWorkFrom, onGiveUp, onBackToOwn }: { suites?: CompanySuite[]; activeSlot?: string; onWorkFrom?: (slotId: string) => void; onGiveUp?: (slotId: string, orgId: number) => void; onBackToOwn?: () => void;  orgs: Array<{ orgId: number; orgName: string }>; onClose: () => void; onNote: (s: string) => void; bank: number; takeFromBank: (n: number) => boolean; giveToBank: (n: number) => void }) {
  const [acct, setAcct] = useState<Account | null>(null);
  const [amt, setAmt] = useState("1000");
  const [busy, setBusy] = useState(false);
  const [orgId, setOrgId] = useState<number | null>(orgs[0]?.orgId ?? null);
  const [data, setData] = useState<Ranks | null | "none">(null);
  const load = (id: number) => {
    setData(null);
    void fetch(`${base()}api/sim/world/org/${id}/ranks`, { credentials: "include" })
      .then(async (r) => (r.ok ? ((await r.json()) as Ranks) : "none"))
      .catch(() => "none" as const)
      .then(setData);
  };
  const loadAcct = (id: number) => { setAcct(null); void fetch(`${base()}api/sim/world/org/${id}/account`, { credentials: "include" }).then(async (r) => (r.ok ? setAcct((await r.json()) as Account) : null)).catch(() => null); };
  useEffect(() => { if (orgId !== null) { load(orgId); loadAcct(orgId); } }, [orgId]);
  // money moves through the city server, guarded on the balance; your own bank is charged first and refunded if it fails
  const move = async (step: "deposit" | "withdraw") => {
    const n = Math.floor(Number(amt));
    if (orgId === null || !(n >= 1) || busy) return;
    if (step === "deposit" && !takeFromBank(n)) { onNote("NOT ENOUGH IN YOUR BANK"); return; }
    setBusy(true);
    const r = await fetch(`${base()}api/sim/world/org/${orgId}/account/${step}`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ amount: n }) }).catch(() => null);
    const j = r ? ((await r.json().catch(() => ({}))) as Partial<Account> & { error?: string }) : { error: "No connection" };
    setBusy(false);
    if (!r?.ok) { if (step === "deposit") giveToBank(n); onNote((j.error ?? "THE BANK SAID NO").toUpperCase()); return; }
    if (step === "withdraw") giveToBank(n);
    setAcct((a) => (a ? { ...a, balance: j.balance ?? a.balance, ledger: j.ledger ?? a.ledger } : a));
    onNote(step === "deposit" ? `PAID ${ƒ(n)} INTO THE COMPANY ACCOUNT` : `TOOK ${ƒ(n)} FROM THE COMPANY ACCOUNT`);
  };
  const setRank = async (p: Person, rank: number) => {
    if (orgId === null) return;
    const r = await fetch(`${base()}api/sim/world/org/${orgId}/rank`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pick: p.pick, rank }) }).catch(() => null);
    const j = r ? ((await r.json().catch(() => ({}))) as { error?: string }) : { error: "No connection" };
    if (r?.ok && data && data !== "none") onNote(`${p.name} IS ${data.names[rank]} NOW`);
    else onNote((j.error ?? "COULDN'T CHANGE THAT").toUpperCase());
    load(orgId);
  };
  const btn = "px-2 py-1 text-[10px] tracking-[0.1em]";
  return (
    <div data-testid="panel-company" className="absolute left-1/2 top-16 z-50 w-[340px] max-w-[94vw] -translate-x-1/2 overflow-y-auto p-3 font-mono text-[11px]" style={{ background: "#05060a", color: amber, border: `1px solid ${amber}`, maxHeight: "calc(100dvh - 180px)" }}>
      <div className="flex items-center justify-between">
        <div className="tracking-[0.25em]">COMPANY</div>
        <button type="button" className={btn} style={{ background: "#05060a", color: amber, border: "1px solid #6b5433" }} onClick={onClose} data-testid="button-company-close">CLOSE</button>
      </div>
      {!orgs.length && <p className="mt-2 text-[#a8864f]">YOU ARE NOT IN A COMPANY YET.</p>}
      {orgs.length > 1 && (
        <select className="mt-2 w-full px-1 py-1" style={{ background: "#05060a", color: amber, border: "1px solid #6b5433" }} value={orgId ?? ""} onChange={(e) => setOrgId(Number(e.target.value))} data-testid="select-company">
          {orgs.map((o) => <option key={o.orgId} value={o.orgId}>{o.orgName.toUpperCase()}</option>)}
        </select>
      )}
      {data === null && orgs.length > 0 && <p className="mt-2 text-[#a8864f]">LOADING…</p>}
      {data === "none" && <p className="mt-2 text-[#a8864f]">COULDN'T LOAD THIS COMPANY.</p>}
      {orgId !== null && (
        <div className="mt-2 space-y-1 border border-[#3a2f1a] p-2" data-testid="section-company-suites">
          <div className="tracking-[0.15em]">THE COMPANY'S SUITES</div>
          {suites.filter((c) => c.orgId === orgId).length === 0 && <p className="text-[#a8864f]">NONE YET · THE CEO OR DIGITAL MANAGER BUYS ONE FROM ANY FOR RENT SIGN OR SHADOW SPACE, PAID FROM THE COMPANY ACCOUNT</p>}
          {suites.filter((c) => c.orgId === orgId).map((c) => (
            <div key={c.slotId} className="flex flex-wrap items-center gap-1">
              <span className="mr-auto">SUITE {c.slotId}{c.slotId === activeSlot ? " · YOU WORK HERE" : ""}</span>
              {c.canRun && c.slotId !== activeSlot && <button type="button" data-testid={`button-work-${c.slotId}`} className="border border-[#3a2f1a] bg-black px-2 py-1" onClick={() => onWorkFrom?.(c.slotId)}>WORK FROM HERE</button>}
              {c.canGive && <button type="button" data-testid={`button-giveup-${c.slotId}`} className="border border-[#3a2f1a] bg-black px-2 py-1 text-[#ff9a5a]" onClick={() => onGiveUp?.(c.slotId, c.orgId)}>GIVE UP</button>}
            </div>
          ))}
          {activeSlot && suites.some((c) => c.slotId === activeSlot) && <button type="button" data-testid="button-back-to-own" className="w-full border border-[#3a2f1a] bg-black px-2 py-1" onClick={() => onBackToOwn?.()}>BACK TO MY OWN SUITE</button>}
        </div>
      )}
      {acct && (
        <div className="mt-2 space-y-1 border border-[#3a2f1a] p-2" data-testid="section-company-account">
          <div className="flex justify-between tracking-[0.15em]"><span>BANCO OMBRA · BUSINESS</span><span data-testid="text-company-balance">{ƒ(acct.balance)}</span></div>
          <div className="flex items-center gap-1">
            <input inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value.replace(/\D/g, "").slice(0, 8))} className="w-24 px-1 py-1" style={{ background: "#05060a", color: amber, border: "1px solid #6b5433" }} data-testid="input-company-amount" />
            <button type="button" disabled={busy} className={btn} style={{ background: "#2a1d08", color: amber, border: "1px solid #6b5433" }} onClick={() => void move("deposit")} data-testid="button-company-deposit">PAY IN</button>
            {acct.canSpend && <button type="button" disabled={busy} className={btn} style={{ background: "#05060a", color: amber, border: "1px solid #6b5433" }} onClick={() => void move("withdraw")} data-testid="button-company-withdraw">TAKE OUT</button>}
          </div>
          <p className="text-[10px] text-[#a8864f]">YOUR BANK {ƒ(bank)}. {acct.canSpend ? "YOU CAN SPEND FROM IT." : "ONLY THE CEO OR DIGITAL MANAGER TAKES MONEY OUT."}</p>
          {acct.ledger.slice(0, 5).map((l, i) => <div key={i} className="flex justify-between text-[10px] text-[#a8864f]"><span className="truncate">{l.name} · {l.note}</span><span style={{ color: l.amount >= 0 ? "#8fd18f" : "#e88" }}>{l.amount >= 0 ? "+" : "−"}{ƒ(Math.abs(l.amount))}</span></div>)}
        </div>
      )}
      {data && data !== "none" && (
        <div className="mt-2 space-y-1">
          <p className="text-[10px] text-[#a8864f]">YOU ARE {data.names[data.myRank]}. YOU SET ANYONE BELOW YOU. MANAGER AND UP HAND OUT OFFICES.</p>
          {data.people.map((p) => {
            const canSet = !p.me && data.myRank < p.rank;
            return (
              <div key={p.pick} className="flex items-center justify-between gap-2 border-t border-[#2a2416] pt-1" data-testid={`row-person-${p.pick}`}>
                <span className="truncate">{p.name}{p.me ? " (YOU)" : ""}</span>
                {canSet ? (
                  <select className="px-1 py-1 text-[10px]" style={{ background: "#05060a", color: amber, border: "1px solid #6b5433" }} value={p.rank} onChange={(e) => void setRank(p, Number(e.target.value))} data-testid={`select-rank-${p.pick}`}>
                    {data.names.map((n, i) => (i > data.myRank ? <option key={n} value={i}>{n}</option> : null))}
                  </select>
                ) : <span className="text-[10px] text-[#a8864f]">{data.names[p.rank]}</span>}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
