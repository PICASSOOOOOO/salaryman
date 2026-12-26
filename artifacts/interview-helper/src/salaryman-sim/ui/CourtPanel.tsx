import { useState, type CSSProperties } from "react";
import { caseLine, COUNSEL, FILING_FEE, GUARD_PRICE, PREP_EDGE, settlement, winOdds, WITNESS_PRICE, type Bench, type Court } from "../data/lawsuit";
import { RAID_BY } from "../data/raids";

/** LAWYERUP's counter and SHADOW COURT's docket in one panel: the case against you (or yours), its odds and your moves. */
const btn: CSSProperties = { background: "#0b0d10", color: "#ffb347", border: "1px solid #ffb34788", borderRadius: 4, padding: "8px 10px", minHeight: 40, fontFamily: "inherit", fontSize: 12, cursor: "pointer", textAlign: "left" };
const card: CSSProperties = { border: "1px solid #ffb34744", borderRadius: 6, padding: 10, marginTop: 8 };
const dim: CSSProperties = { color: "#a8864f" };
const f = (n: number) => `ƒ${Math.round(n).toLocaleString("en-US")}`;
const when = (t: number) => new Date(t).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });

export type CourtMove = { kind: "counsel"; tier: 1 | 2 } | { kind: "lean"; witness: string } | { kind: "guard"; witness: string } | { kind: "settle" } | { kind: "hear" } | { kind: "file" };
export function CourtPanel({ court, bench, price, available, onMove, onClose }: { court: Court; bench: Bench; price: (n: number) => number; available: number; onMove: (m: CourtMove) => void; onClose: () => void }) {
  const [sure, setSure] = useState<string | null>(null);
  const c = court.open, now = Date.now();
  const pct = c ? Math.round(winOdds(c, bench) * 100) : 0;
  /** big moves ask for a second tap */
  const twice = (id: string, m: CourtMove) => () => { if (sure === id) { setSure(null); onMove(m); } else setSure(id); };
  return (
    <div data-ui-panel="" data-ui-modal="" data-testid="court-panel" style={{ position: "absolute", left: "50%", top: "50%", transform: "translate(-50%,-50%)", zIndex: 60, width: "min(520px, 94vw)", maxHeight: "calc(100% - 24px)", overflowY: "auto", background: "#07080a", color: "#d6be8c", border: "1px solid #ffb347", borderRadius: 8, padding: 14, fontFamily: "ui-monospace, Menlo, monospace", fontSize: 12, lineHeight: 1.45 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <b style={{ flex: 1, color: "#ffb347", fontSize: 14, letterSpacing: 2 }}>SHADOW COURT</b>
        <span style={dim}>COUNSEL BY LAWYERUP</span>
        <button type="button" style={btn} onClick={onClose} data-testid="court-close">✕</button>
      </div>
      {!c && <div style={card} data-testid="court-empty">NO CASE OPEN. NOBODY IS SUING YOU TODAY.</div>}
      {!c && court.claim && (
        <div style={card} data-testid="court-claim">
          <div style={{ color: "#ffb347" }}>{`${RAID_BY[court.claim.by]} ${court.claim.what === "STOLEN IP" ? "COPIED YOUR BUSINESS" : court.claim.what === "FRAUD" ? "SENT YOU A FAKE BILL" : court.claim.what === "BURGLARY" ? "ROBBED YOUR OFFICE" : court.claim.what === "STOLEN CLIENT LIST" ? "STOLE YOUR CLIENT LIST" : "BURNED YOUR OFFICE"}`}</div>
          <div>{`YOU CAN SUE FOR ${f(court.claim.damages)}.`}</div>
          <button type="button" style={{ ...btn, marginTop: 8, width: "100%" }} disabled={available < price(FILING_FEE)} onClick={() => onMove({ kind: "file" })} data-testid="court-file">{`FILE SUIT · ${f(price(FILING_FEE))}`}</button>
        </div>
      )}
      {c && (
        <>
          <div style={card}>
            <div style={{ color: "#ffb347", fontSize: 13 }} data-testid="court-case">{caseLine(c)}</div>
            <div>{`${c.claim} · ${f(c.damages)} IN DAMAGES`}</div>
            <div style={dim}>{`HEARING AT ${when(c.hearingAt)}`}</div>
            <div style={{ marginTop: 8, display: "flex", alignItems: "center", gap: 10 }}>
              <div style={{ flex: 1, height: 8, background: "#1c1710", borderRadius: 4, overflow: "hidden" }}><div style={{ width: `${pct}%`, height: "100%", background: pct >= 60 ? "#5dff7a" : pct >= 40 ? "#ffb347" : "#ff6a4a" }} /></div>
              <b data-testid="court-odds" style={{ color: pct >= 60 ? "#5dff7a" : pct >= 40 ? "#ffb347" : "#ff6a4a" }}>{`${pct}% TO WIN`}</b>
            </div>
            {c.proof && <div style={{ color: "#5dff7a", marginTop: 6 }}>YOUR IDEA IS REGISTERED. THE JUDGE HAS THE PAPERS.</div>}
            {c.tampered && <div style={{ color: "#ff6a4a", marginTop: 6 }}>THE JUDGE KNOWS YOU LEANED ON A WITNESS.</div>}
          </div>
          <div style={card}>
            <div style={dim}>{c.side === "defendant" ? "WITNESSES AGAINST YOU" : "WITNESSES FOR YOU"}</div>
            {c.witnesses.map((w) => {
              const gone = !!bench.dead?.has(w.id);
              const up = w.state === "standing" && !gone;
              return (
                <div key={w.id} style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 6, minHeight: 40 }}>
                  <span style={{ flex: 1, color: up ? "#ffb347" : "#7d6a4a" }}>{`${w.name.toUpperCase()}${gone ? " · DEAD" : w.state === "bought" ? " · SAW NOTHING NOW" : w.state === "scared" ? " · TOO AFRAID TO TALK" : w.guarded ? " · GUARDED" : ""}`}</span>
                  {up && c.side === "defendant" && !c.tampered && <button type="button" style={btn} disabled={available < price(WITNESS_PRICE)} onClick={twice(`l${w.id}`, { kind: "lean", witness: w.id })} data-testid="court-lean">{sure === `l${w.id}` ? "SURE? 3 IN 10 TALK" : `PAY OFF · ${f(price(WITNESS_PRICE))}`}</button>}
                  {up && c.side === "plaintiff" && !w.guarded && <button type="button" style={btn} disabled={available < price(GUARD_PRICE)} onClick={() => onMove({ kind: "guard", witness: w.id })} data-testid="court-guard">{`GUARD · ${f(price(GUARD_PRICE))}`}</button>}
                </div>
              );
            })}
            {c.side === "plaintiff" && c.witnesses.some((w) => w.state === "standing" && !w.guarded) && <div style={{ ...dim, marginTop: 6 }}>{`${RAID_BY[c.by]} WILL TRY TO SCARE THEM OFF. A MUSCLE GUARD STAYS UNTIL THE HEARING.`}</div>}
          </div>
          <div style={card}>
            <div style={dim}>{`YOUR COUNSEL · ${COUNSEL[c.counsel].name}${c.counsel ? ` · UP TO +${Math.round(PREP_EDGE * 100)}% WITH TIME TO PREPARE` : ""}`}</div>
            {COUNSEL.filter((x) => x.id > c.counsel).map((x) => (
              <button key={x.id} type="button" style={{ ...btn, width: "100%", marginTop: 6 }} disabled={available < price(x.fee)} onClick={() => onMove({ kind: "counsel", tier: x.id as 1 | 2 })} data-testid={`court-counsel-${x.id}`}>
                {`HIRE ${/^[AEIOU]/.test(x.name) ? "AN" : "A"} ${x.name} · ${f(price(x.fee))}`}<span style={dim}>{` · +${Math.round((x.edge - COUNSEL[c.counsel].edge) * 100)}% · ${x.note}`}</span>
              </button>
            ))}
          </div>
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 8 }}>
            <button type="button" style={btn} onClick={twice("settle", { kind: "settle" })} data-testid="court-settle">{sure === "settle" ? "SURE?" : c.side === "defendant" ? `SETTLE · PAY ${f(settlement(c))}` : `SETTLE · TAKE ${f(settlement(c))}`}</button>
            <button type="button" style={btn} onClick={twice("hear", { kind: "hear" })} data-testid="court-hear">{sure === "hear" ? `SURE? ${pct}%` : now >= c.hearingAt ? "ENTER THE COURT" : "SEE THE JUDGE NOW"}</button>
          </div>
        </>
      )}
      {court.past.length > 0 && (
        <div style={card}>
          <div style={dim}>PAST CASES</div>
          {court.past.slice(0, 5).map((p) => <div key={p.id} style={{ color: p.outcome === "won" ? "#5dff7a" : p.outcome === "lost" ? "#ff6a4a" : "#d6be8c" }}>{`${caseLine(p)} · ${p.claim} · ${(p.outcome ?? "").toUpperCase()}`}</div>)}
        </div>
      )}
    </div>
  );
}
