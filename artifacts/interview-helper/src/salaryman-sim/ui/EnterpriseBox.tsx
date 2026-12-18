import { useState } from "react";
import type { Enterprise } from "../data/enterprises";

/**
 * The real side of a shop that is a real enterprise (ORIGINAL PAINT): who owns it, BUY THE REAL ONE (a real-sale inquiry
 * to the owner), the real store's link once it is on, and for the owner CLAIM and the website setting.
 */
export function EnterpriseBox({ brand, ent, canClaim, models, onClaim, onInquire, onSite }: {
  brand: string; ent: Enterprise | null; canClaim: boolean; models: string[];
  onClaim: () => void; onInquire: (model: string, note: string) => void; onSite: (url: string, on: boolean) => void;
}) {
  const [model, setModel] = useState(models[0] ?? "");
  const [note, setNote] = useState("");
  const [url, setUrl] = useState(ent?.siteUrl ?? "https://originalpaintvespa.com");
  const btn = { background: "#0b0b0b", border: "1px solid #a8864f", color: "#f2c46d", padding: "6px 10px", fontSize: 11, letterSpacing: "0.15em", minHeight: 34 } as const;
  const field = { background: "#050505", border: "1px solid #3a3020", color: "#f2e6c8", padding: "6px 8px", fontSize: 11, width: "100%" } as const;
  return (
    <div className="mt-3 space-y-2 border-t border-[#3a3020] pt-3 text-[11px] tracking-[0.12em]" data-testid="enterprise-box">
      <div className="text-[#f2c46d]">{brand} · A REAL VESPA STORE{ent ? ` · OWNER ${ent.ownerName}` : " · UNCLAIMED"}</div>
      {!ent && canClaim && <button type="button" style={btn} onClick={onClaim}>CLAIM THIS BUSINESS · NPCs KEEP RUNNING IT</button>}
      {ent && !ent.mine && (
        <>
          <div className="text-[#cdbb95]">WANT THE REAL THING? ASK THE OWNER. THEY ANSWER REAL SALES BY DIRECT MESSAGE.</div>
          <select style={field} value={model} onChange={(e) => setModel(e.target.value)}>{models.map((m) => <option key={m} value={m}>{m}</option>)}</select>
          <input style={field} maxLength={280} placeholder="A NOTE (OPTIONAL)" value={note} onChange={(e) => setNote(e.target.value)} />
          <button type="button" style={btn} onClick={() => { onInquire(model, note); setNote(""); }}>BUY THE REAL ONE · SEND INQUIRY</button>
        </>
      )}
      {ent?.siteOn && ent.siteUrl && <a href={ent.siteUrl} target="_blank" rel="noopener noreferrer" style={{ ...btn, display: "inline-block", textDecoration: "none" }}>VISIT THE REAL STORE ↗</a>}
      {ent?.mine && (
        <>
          <div className="text-[#82db93]">YOU OWN THIS BUSINESS · NPCs RUN THE COUNTER · REAL-SALE INQUIRIES COME TO YOUR NOTIFICATIONS</div>
          <input style={field} placeholder="REAL STORE ADDRESS (https://…)" value={url} onChange={(e) => setUrl(e.target.value)} />
          <div className="flex gap-2">
            <button type="button" style={btn} onClick={() => onSite(url, true)}>SHOW THE LINK</button>
            <button type="button" style={btn} onClick={() => onSite(url, false)}>HIDE IT</button>
          </div>
          {!ent.siteOn && <div className="text-[#a8864f]">THE LINK STAYS HIDDEN UNTIL YOU SHOW IT</div>}
        </>
      )}
    </div>
  );
}
