// COMPANY (user, Dec 21): the chain of command of each org you belong to. The org owner is CEO; each rank sets the
// people below it, only to ranks below its own. MANAGER and up hand out the company's offices.
import { useEffect, useState } from "react";

const amber = "#f2b84b";
const base = () => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
type Person = { pick: string; name: string; rank: number; me: boolean };
type Ranks = { names: string[]; myRank: number; people: Person[] };

export function CompanyPanel({ orgs, onClose, onNote }: { orgs: Array<{ orgId: number; orgName: string }>; onClose: () => void; onNote: (s: string) => void }) {
  const [orgId, setOrgId] = useState<number | null>(orgs[0]?.orgId ?? null);
  const [data, setData] = useState<Ranks | null | "none">(null);
  const load = (id: number) => {
    setData(null);
    void fetch(`${base()}api/sim/world/org/${id}/ranks`, { credentials: "include" })
      .then(async (r) => (r.ok ? ((await r.json()) as Ranks) : "none"))
      .catch(() => "none" as const)
      .then(setData);
  };
  useEffect(() => { if (orgId !== null) load(orgId); }, [orgId]);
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
