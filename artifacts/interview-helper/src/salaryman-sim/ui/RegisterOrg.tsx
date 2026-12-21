import { useState } from "react";
import { BUSINESS_INDUSTRY_GROUPS } from "../../lib/business-industries";

/** Registering a new business from inside the sim, the same fields and the same API (`POST /api/orgs`) as THE OFFICE's
 *  business registration (user, Dec 21: "the registration of a new org should go through a process similar to the
 *  desktop version but in the mobile version"). */
const SIZES = ["1-10", "11-50", "51-200", "201-500", "500+"];
const amber = "#ffb347";
const field = { background: "#05060a", border: "1px solid #6b5433", borderRadius: 8, color: amber } as const;

export function RegisterOrg({ onDone, onCancel }: { onDone: (org: { id: number; name: string }) => void; onCancel: () => void }) {
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [size, setSize] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (name.trim().length < 2) { setErr("NAME MUST BE AT LEAST 2 CHARACTERS"); return; }
    if (!industry) { setErr("PICK AN INDUSTRY"); return; }
    setBusy(true); setErr("");
    try {
      const base = (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
      const r = await fetch(`${base}api/orgs`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: name.trim(), industry, size: size || undefined }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { setErr(String(d.error ?? "REGISTRATION FAILED").toUpperCase()); setBusy(false); return; }
      const org = d.org ?? d;
      onDone({ id: Number(org.id), name: String(org.name ?? name.trim()) });
    } catch { setErr("NETWORK ERROR · TRY AGAIN"); }
    setBusy(false);
  };
  return (
    <div data-testid="panel-register-org" className="w-full max-w-[340px] space-y-3 text-left font-mono text-xs tracking-[0.12em]" style={{ color: amber }}>
      <div className="text-center text-sm tracking-[0.25em]">REGISTER A BUSINESS</div>
      <label className="block">BUSINESS NAME
        <input data-testid="input-org-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} className="mt-1 block min-h-[44px] w-full px-3" style={field} placeholder="YOUR COMPANY NAME" />
      </label>
      <label className="block">INDUSTRY
        <select data-testid="select-org-industry" value={industry} onChange={(e) => setIndustry(e.target.value)} className="mt-1 block min-h-[44px] w-full px-2" style={field}>
          <option value="">— PICK ONE —</option>
          {BUSINESS_INDUSTRY_GROUPS.map((g) => (
            <optgroup key={g.label} label={g.label.toUpperCase()}>
              {g.options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </optgroup>
          ))}
        </select>
      </label>
      <label className="block">SIZE
        <select data-testid="select-org-size" value={size} onChange={(e) => setSize(e.target.value)} className="mt-1 block min-h-[44px] w-full px-2" style={field}>
          <option value="">— OPTIONAL —</option>
          {SIZES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </label>
      {err && <div data-testid="text-register-error" style={{ color: "#ff6b6b" }}>{err}</div>}
      <button type="button" data-testid="button-register-org" disabled={busy} onClick={() => { void submit(); }} className="min-h-[44px] w-full" style={{ background: "#05060a", border: `2px solid ${amber}`, borderRadius: 10, color: amber, opacity: busy ? 0.5 : 1 }}>{busy ? "REGISTERING…" : "REGISTER"}</button>
      <button type="button" data-testid="button-register-cancel" onClick={onCancel} className="min-h-[40px] w-full text-[10px]" style={{ background: "#05060a", border: "1px solid rgba(255,179,71,.45)", borderRadius: 10, color: "rgba(255,179,71,.75)" }}>BACK</button>
    </div>
  );
}
