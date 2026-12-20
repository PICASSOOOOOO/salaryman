import { useState } from "react";
import { collectorValue, lineOfUse, quartersRetired } from "../data/releases";
import { tradeItem } from "../data/trades";
import { isRideName, MARKET_FEE, type Listing } from "../data/market";
import { weightOf } from "../data/cargo";

/**
 * SECONDHAND (working name): the city's second-hand marketplace (user, Dec 19). Browse what other players are selling
 * (RIDES or EVERYTHING), buy it once, list anything you carry at your own price, and collect what sold.
 */
export type Sellable = { where: "hand" | "case"; index: number; name: string; detail?: string };
export function MarketPanel({ listings, sellable, available, onBuy, onList, onWithdraw, onCollect, onClose }: {
  listings: Listing[] | null; sellable: Sellable[]; available: number;
  onBuy: (l: Listing) => void; onList: (s: Sellable, price: number, note: string) => void; onWithdraw: (l: Listing) => void; onCollect: (l: Listing) => void; onClose: () => void;
}) {
  const [tab, setTab] = useState<"rides" | "all" | "sell" | "mine">("rides");
  const [pick, setPick] = useState<number | null>(null);
  const [price, setPrice] = useState("");
  const [note, setNote] = useState("");
  const amber = "#ffb347", dim = "#8a7350";
  const btn = { background: "#05060a", color: amber, border: "1px solid #6b5433", fontSize: 10, padding: "6px 8px", minHeight: 32 } as const;
  const open = (listings ?? []).filter((l) => l.status === "listed");
  const shown = tab === "rides" ? open.filter((l) => l.kind === "ride" && !l.mine) : tab === "all" ? open.filter((l) => !l.mine) : [];
  const mine = (listings ?? []).filter((l) => l.mine);
  const toCollect = mine.filter((l) => l.status === "sold");
  const ride = (l: Listing) => { try { const d = JSON.parse(l.data ?? "{}") as { cond?: number; charge?: number; mods?: string[]; line?: string }; const yr = lineOfUse(d.line ? `ride:x:x:${d.line}` : undefined).year; const out = quartersRetired(d.line ? `ride:x:x:${d.line}` : undefined) > 0; return `MODEL YEAR ${yr}${out ? " · CLASSIC, NO LONGER MADE" : ""} · CONDITION ${Math.round(d.cond ?? 100)}% · CHARGE ${Math.round(d.charge ?? 100)}%${d.mods?.length ? ` · ${d.mods.length} ADD-ON${d.mods.length > 1 ? "S" : ""}` : ""}`; } catch { return ""; } };
  const sel = pick !== null ? sellable[pick] : null;
  const p = Math.floor(Number(price) || 0);
  return (
    <div className="pointer-events-auto absolute left-1/2 top-16 z-40 w-[min(380px,94vw)] -translate-x-1/2 space-y-2 border p-3 font-mono text-xs" style={{ background: "#05060a", borderColor: "#b8862f", color: amber, maxHeight: "calc(100dvh - 160px)", overflowY: "auto" }} data-testid="panel-market">
      <div className="flex items-center justify-between"><span className="tracking-[0.3em]">SECONDHAND<span className="block text-[8px] tracking-normal" style={{ color: dim }}>11AFTER11://SECONDHAND</span></span><button type="button" style={btn} onClick={onClose} data-testid="button-market-close">✕</button></div>
      <p className="text-[9px] leading-4" style={{ color: dim }}>{`RUN BY ELEVEN AFTER ELEVEN (THE CORNER STORE, FLOOR 11), WHO TAKE ${Math.round(MARKET_FEE * 100)}% OF EVERY SALE. BUY AND SELL ANYTHING WITH PLAYERS IN YOUR CITY, AS OFTEN AS YOU LIKE. NEW RIDES ARE FINITE: THREE OF EACH MODEL A CITY.`}</p>
      {toCollect.length > 0 && <div className="space-y-1" data-testid="market-collect">{toCollect.map((l) => (
        <button key={l.id} type="button" style={{ ...btn, width: "100%", color: "#7dffb0", borderColor: "#2f5a40" }} onClick={() => onCollect(l)} data-testid={`button-collect-${l.id}`}>{`SOLD TO ${l.buyer ?? "A PLAYER"} · ${l.item} · COLLECT ƒ${l.collect.toLocaleString()}`}</button>
      ))}</div>}
      <div className="grid grid-cols-4 gap-1">
        {([["rides", "RIDES"], ["all", "EVERYTHING"], ["sell", "SELL"], ["mine", `MINE ${mine.filter((l) => l.status === "listed").length || ""}`]] as const).map(([k, label]) => (
          <button key={k} type="button" style={{ ...btn, background: tab === k ? "#2a1d08" : "#05060a", borderColor: tab === k ? amber : "#6b5433" }} onClick={() => setTab(k)} data-testid={`tab-market-${k}`}>{label.trim()}</button>
        ))}
      </div>
      {listings === null && <p className="text-[10px]" style={{ color: dim }}>THE BOARD ISN'T ANSWERING. TRY AGAIN IN A MOMENT.</p>}
      {(tab === "rides" || tab === "all") && listings && (shown.length ? shown.map((l) => (
        <div key={l.id} className="space-y-1 border p-2" style={{ borderColor: "#3a2c18" }} data-testid={`listing-${l.id}`}>
          <div className="flex justify-between"><span>{l.item}</span><span>{`ƒ${l.price.toLocaleString()}`}</span></div>
          <div className="text-[9px]" style={{ color: dim }}>{`${l.seller}${l.kind === "ride" ? ` · ${ride(l)}` : ` · WEIGHT ${weightOf(l.item)}`}`}</div>
          {l.note && <div className="text-[10px]">{`"${l.note}"`}</div>}
          <button type="button" style={btn} disabled={available < l.price} onClick={() => onBuy(l)} data-testid={`button-buy-${l.id}`}>{available < l.price ? "NOT ENOUGH" : `BUY · ƒ${l.price.toLocaleString()}`}</button>
        </div>
      )) : <p className="text-[10px]" style={{ color: dim }}>{tab === "rides" ? "NO RIDES FOR SALE RIGHT NOW." : "NOTHING FOR SALE RIGHT NOW."}</p>)}
      {tab === "sell" && (
        <div className="space-y-2" data-testid="market-sell">
          {sellable.length ? (
            <div className="flex flex-wrap gap-1">{sellable.map((s, i) => (
              <button key={`${s.where}-${s.index}`} type="button" style={{ ...btn, background: pick === i ? "#2a1d08" : "#05060a", borderColor: pick === i ? amber : "#6b5433" }} onClick={() => setPick(i)} data-testid={`button-sellpick-${i}`}>{s.name}</button>
            ))}</div>
          ) : <p className="text-[10px]" style={{ color: dim }}>NOTHING TO SELL. CARRY IT IN YOUR HANDS OR YOUR SUITCASE.</p>}
          {sel && (
            <div className="space-y-1 border p-2" style={{ borderColor: "#3a2c18" }}>
              <div>{sel.name}{sel.detail ? <span className="text-[9px]" style={{ color: dim }}>{` · ${sel.detail}`}</span> : null}</div>
              {(() => { const t = tradeItem(sel.name); if (!t?.use?.startsWith("ride:")) return null; const v = collectorValue(t.price, t.use); const out = quartersRetired(t.use) > 0; return <div className="text-[9px]" style={{ color: out ? "#82db93" : dim }}>{`MODEL YEAR ${lineOfUse(t.use).year} · ${out ? `CLASSIC · COLLECTORS PAY ABOUT ƒ${v.toLocaleString()}` : `STILL ON ORIGINAL PAINT'S FLOOR AT ƒ${t.price.toLocaleString()}`}`}</div>; })()}
              <div className="flex items-center gap-2">
                <span className="text-[10px]">PRICE ƒ</span>
                <input value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9]/g, ""))} inputMode="numeric" placeholder="0" style={{ width: 90, background: "#05060a", color: amber, border: "1px solid #6b5433", fontSize: 11, padding: 4 }} data-testid="input-market-price" />
              </div>
              <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 120))} placeholder={isRideName(sel.name) ? "a line for buyers (optional)" : "a line for buyers (optional)"} style={{ width: "100%", background: "#05060a", color: amber, border: "1px solid #6b5433", fontSize: 10, padding: 4 }} data-testid="input-market-note" />
              <button type="button" style={btn} disabled={p < 1} onClick={() => { onList(sel, p, note); setPick(null); setPrice(""); setNote(""); }} data-testid="button-market-list">{p < 1 ? "SET A PRICE" : `LIST FOR ƒ${p.toLocaleString()} · YOU GET ƒ${Math.floor(p * (1 - MARKET_FEE)).toLocaleString()}`}</button>
            </div>
          )}
        </div>
      )}
      {tab === "mine" && (mine.filter((l) => l.status === "listed").length ? mine.filter((l) => l.status === "listed").map((l) => (
        <div key={l.id} className="flex items-center justify-between gap-2 border p-2" style={{ borderColor: "#3a2c18" }} data-testid={`mine-${l.id}`}>
          <span>{`${l.item} · ƒ${l.price.toLocaleString()}`}</span>
          <button type="button" style={btn} onClick={() => onWithdraw(l)} data-testid={`button-withdraw-${l.id}`}>TAKE IT BACK</button>
        </div>
      )) : <p className="text-[10px]" style={{ color: dim }}>YOU HAVE NOTHING LISTED.</p>)}
    </div>
  );
}
