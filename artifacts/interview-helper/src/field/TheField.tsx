import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { apiFetch } from "@/lib/api-client";
import {
  histogram, pnlVsRealizedVol, simulateMarketMaker,
  type MarketMakerInputs, type MarketMakerResult, type Side,
} from "./market-maker";

const INK = "#111111";
const MUTED = "#514B42";
const RULE = "#D8D1C3";
const DISCLAIMER = "Educational simulation. Simplified model: one option, daily hedging, constant volatility, no fees, no jumps. Not trading advice.";

type Run = {
  inputs: MarketMakerInputs;
  result: MarketMakerResult;
  bins: ReturnType<typeof histogram>;
  curve: ReturnType<typeof pnlVsRealizedVol>;
};

const money = (v: number) => `${v < 0 ? "−" : ""}$${Math.abs(v).toFixed(4)}`;
const clamp = (v: number, lo: number, hi: number) => (Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : lo);

// Logs one run as a JSON file in the user's Data Vault (same upload → register path as other features).
async function logRunToVault(run: Run): Promise<string> {
  const { result, inputs } = run;
  const name = `the-field-market-maker-${new Date().toISOString().replace(/[:.]/g, "-")}.json`;
  const blob = new Blob([JSON.stringify({
    kind: "the-field/market-maker-run",
    at: new Date().toISOString(),
    disclaimer: DISCLAIMER,
    inputs,
    outputs: {
      fairPrice: result.fairPrice, tradePrice: result.tradePrice, meanPnl: result.meanPnl,
      pctProfitable: result.pctProfitable, split: result.split, histogram: run.bins, pnlVsRealizedVol: run.curve,
    },
  }, null, 2)], { type: "application/json" });
  const urlRes = await apiFetch("/api/storage/uploads/request-url", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, size: blob.size, contentType: "application/json" }),
  });
  if (!urlRes.ok) throw new Error(urlRes.status === 401 ? "sign in to log runs" : `upload refused (HTTP ${urlRes.status})`);
  const { uploadURL, objectPath } = await urlRes.json();
  const put = await fetch(uploadURL, { method: "PUT", body: blob, headers: { "Content-Type": "application/json" } });
  if (!put.ok) throw new Error(`upload failed (HTTP ${put.status})`);
  const reg = await apiFetch("/api/tools/documents/files/register", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, objectPath, mimeType: "application/json", fileSize: blob.size }),
  });
  if (!reg.ok) {
    const err = await reg.json().catch(() => ({}));
    throw new Error(err.error || `register failed (HTTP ${reg.status})`);
  }
  return name;
}

function Slider({ id, label, value, min, max, step, format, onChange }: {
  id: string; label: string; value: number; min: number; max: number; step: number;
  format: (v: number) => string; onChange: (v: number) => void;
}) {
  return (
    <label htmlFor={id} className="block">
      <span className="flex justify-between font-mono text-[10px] font-bold tracking-wider text-[#514B42]">
        <span>{label}</span><span className="text-[#111111]">{format(value)}</span>
      </span>
      <input id={id} data-testid={id} type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))} className="mt-1 w-full accent-[#111111]" />
    </label>
  );
}

function NumberField({ id, label, value, onChange }: { id: string; label: string; value: number; onChange: (v: number) => void }) {
  return (
    <label htmlFor={id} className="block">
      <span className="font-mono text-[10px] font-bold tracking-wider text-[#514B42]">{label}</span>
      <input id={id} data-testid={id} type="number" value={value} onChange={(e) => onChange(Number(e.target.value))}
        className="mt-1 w-full rounded border border-[#D8D1C3] bg-white px-2 py-1.5 font-mono text-sm" />
    </label>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded border border-[#D8D1C3] bg-white p-3">
      <div className="font-mono text-[10px] font-bold tracking-wider text-[#514B42]">{label}</div>
      <div className="mt-1 font-mono text-lg font-bold">{value}</div>
    </div>
  );
}

export default function TheField() {
  const [spot, setSpot] = useState(100);
  const [strike, setStrike] = useState(100);
  const [days, setDays] = useState(30);
  const [ratePct, setRatePct] = useState(5);
  const [paths, setPaths] = useState(2000);
  const [ivPct, setIvPct] = useState(20);
  const [rvPct, setRvPct] = useState(20);
  const [spread, setSpread] = useState(0.1);
  const [side, setSide] = useState<Side>("sell");
  const [run, setRun] = useState<Run | null>(null);
  const [vaultMsg, setVaultMsg] = useState("");

  const simulate = () => {
    const inputs: MarketMakerInputs = {
      spot: clamp(spot, 0.01, 1e6), strike: clamp(strike, 0.01, 1e6), days: Math.round(clamp(days, 1, 730)),
      rate: clamp(ratePct, -5, 25) / 100, impliedVol: ivPct / 100, realizedVol: rvPct / 100,
      spread: clamp(spread, 0, 1e4), paths: Math.round(clamp(paths, 100, 20000)), side,
      seed: (Math.random() * 2 ** 32) >>> 0,
    };
    const result = simulateMarketMaker(inputs);
    const next: Run = { inputs, result, bins: histogram(result.pnl), curve: pnlVsRealizedVol(inputs) };
    setRun(next);
    setVaultMsg("Logging to Data Vault…");
    logRunToVault(next)
      .then((name) => setVaultMsg(`Logged to Data Vault: ${name}`))
      .catch((err: Error) => setVaultMsg(`Not logged to Data Vault: ${err.message}`));
  };

  const binData = run?.bins.map((b) => ({ mid: (b.from + b.to) / 2, label: `${money(b.from)} to ${money(b.to)}`, count: b.count })) ?? [];

  return (
    <section className="mx-auto max-w-6xl px-4 pb-10" data-testid="the-field" aria-labelledby="the-field-heading">
      <header className="mb-4 border-b border-[#D8D1C3] pb-3">
        <div className="font-mono text-[10px] font-bold tracking-[.3em] text-[#514B42]">THE FIELD</div>
        <h1 id="the-field-heading" className="mt-1 font-mono text-2xl font-bold tracking-wider">MARKET MAKER SIMULATOR</h1>
        <p role="note" data-testid="the-field-disclaimer" className="mt-2 rounded border border-[#111111] bg-[#EEE8DC] px-3 py-2 text-sm">
          {DISCLAIMER}
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); simulate(); }}>
          <fieldset className="flex gap-2" aria-label="Side">
            {([["sell", "WE SELL THE CALL (ASK)"], ["buy", "CUSTOMER SELLS US THE CALL (BID)"]] as const).map(([value, text]) => (
              <button key={value} type="button" data-testid={`the-field-side-${value}`} aria-pressed={side === value}
                onClick={() => setSide(value)}
                className={`flex-1 rounded border px-2 py-2 font-mono text-[10px] font-bold tracking-wider ${
                  side === value ? "border-[#111111] bg-[#EEE8DC]" : "border-[#D8D1C3] bg-[#FFFCF5] text-[#514B42]"}`}>
                {text}
              </button>
            ))}
          </fieldset>
          <Slider id="the-field-iv" label="IMPLIED VOL" value={ivPct} min={5} max={60} step={0.5} format={(v) => `${v}%`} onChange={setIvPct} />
          <Slider id="the-field-rv" label="REALIZED VOL" value={rvPct} min={5} max={60} step={0.5} format={(v) => `${v}%`} onChange={setRvPct} />
          <Slider id="the-field-spread" label="BID/ASK SPREAD" value={spread} min={0} max={1} step={0.01} format={(v) => `$${v.toFixed(2)}`} onChange={setSpread} />
          <div className="grid grid-cols-2 gap-3">
            <NumberField id="the-field-spot" label="STOCK PRICE" value={spot} onChange={setSpot} />
            <NumberField id="the-field-strike" label="STRIKE" value={strike} onChange={setStrike} />
            <NumberField id="the-field-days" label="DAYS TO EXPIRY" value={days} onChange={setDays} />
            <NumberField id="the-field-rate" label="RATE %" value={ratePct} onChange={setRatePct} />
            <NumberField id="the-field-paths" label="PATHS" value={paths} onChange={setPaths} />
          </div>
          <button type="submit" data-testid="the-field-run"
            className="w-full rounded border border-[#111111] bg-[#111111] py-2.5 font-mono text-xs font-bold tracking-widest text-[#FFFAF0] hover:bg-[#2a2a2a]">
            RUN SIMULATION
          </button>
          {vaultMsg && <p className="font-mono text-[11px] text-[#514B42]" role="status" data-testid="the-field-vault-status">{vaultMsg}</p>}
        </form>

        {!run ? (
          <div className="flex min-h-64 items-center justify-center rounded border border-dashed border-[#D8D1C3] font-mono text-xs text-[#514B42]">
            Set the inputs and press RUN SIMULATION.
          </div>
        ) : (
          <div className="space-y-6" data-testid="the-field-results">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat label="FAIR (BLACK-SCHOLES)" value={money(run.result.fairPrice)} />
              <Stat label={run.inputs.side === "sell" ? "SOLD AT ASK" : "BOUGHT AT BID"} value={money(run.result.tradePrice)} />
              <Stat label="AVG P&L / OPTION" value={money(run.result.meanPnl)} />
              <Stat label="PROFITABLE PATHS" value={`${run.result.pctProfitable.toFixed(1)}%`} />
            </div>

            <div>
              <h2 className="font-mono text-xs font-bold tracking-wider">WHERE THE P&L COMES FROM (AVG / OPTION)</h2>
              <table className="mt-2 w-full font-mono text-sm" data-testid="the-field-split">
                <tbody>
                  {([
                    ["Spread income", run.result.split.spread],
                    ["Theta income", run.result.split.theta],
                    ["Gamma cost", run.result.split.gamma],
                    ["Hedging error & carry", run.result.split.other],
                    ["Total", run.result.meanPnl],
                  ] as const).map(([label, v]) => (
                    <tr key={label} className={`border-b border-[#D8D1C3] ${label === "Total" ? "font-bold" : ""}`}>
                      <td className="py-1">{label}</td><td className="py-1 text-right">{money(v)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <figure>
              <figcaption className="font-mono text-xs font-bold tracking-wider">
                P&L PER PATH — {run.inputs.paths.toLocaleString()} SIMULATED PATHS
              </figcaption>
              <div className="mt-2 h-56" data-testid="the-field-histogram">
                <ResponsiveContainer>
                  <BarChart data={binData} barCategoryGap={2} margin={{ top: 8, right: 8, bottom: 8, left: 8 }}>
                    <CartesianGrid vertical={false} stroke={RULE} />
                    <XAxis dataKey="mid" tickFormatter={(v: number) => v.toFixed(2)} stroke={MUTED} fontSize={10} />
                    <YAxis allowDecimals={false} stroke={MUTED} fontSize={10} width={40} />
                    <Tooltip cursor={{ fill: "#EEE8DC" }} formatter={(v: number) => [v, "paths"]}
                      labelFormatter={(_, p) => p?.[0]?.payload?.label ?? ""} />
                    <Bar dataKey="count" fill={INK} radius={[4, 4, 0, 0]} isAnimationActive={false} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </figure>

            <figure>
              <figcaption className="font-mono text-xs font-bold tracking-wider">
                AVG P&L VS REALIZED VOL (SIMULATED, IMPLIED FIXED AT {run.inputs.impliedVol * 100}%)
              </figcaption>
              <div className="mt-2 h-56" data-testid="the-field-vol-curve">
                <ResponsiveContainer>
                  <LineChart data={run.curve} margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
                    <CartesianGrid vertical={false} stroke={RULE} />
                    <XAxis dataKey="realizedVol" type="number" domain={[10, 30]} tickFormatter={(v: number) => `${v}%`} stroke={MUTED} fontSize={10} />
                    <YAxis tickFormatter={(v: number) => v.toFixed(2)} stroke={MUTED} fontSize={10} width={48} />
                    <Tooltip formatter={(v: number) => [money(v), "avg P&L"]} labelFormatter={(v) => `realized ${v}%`} />
                    <ReferenceLine y={0} stroke={MUTED} />
                    {run.inputs.impliedVol * 100 >= 10 && run.inputs.impliedVol * 100 <= 30 && (
                      <ReferenceLine x={run.inputs.impliedVol * 100} stroke={MUTED} strokeDasharray="4 4"
                        label={{ value: "break-even: realized = implied", position: "insideTopRight", fill: INK, fontSize: 10 }} />
                    )}
                    <Line dataKey="meanPnl" stroke={INK} strokeWidth={2} dot={{ r: 4 }} isAnimationActive={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <details className="mt-2 font-mono text-xs">
                <summary className="cursor-pointer text-[#514B42]">Table view</summary>
                <table className="mt-1 w-full max-w-xs">
                  <tbody>
                    {run.curve.map((p) => (
                      <tr key={p.realizedVol} className="border-b border-[#D8D1C3]">
                        <td className="py-0.5">{p.realizedVol}%</td><td className="py-0.5 text-right">{money(p.meanPnl)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </details>
            </figure>
          </div>
        )}
      </div>
    </section>
  );
}
