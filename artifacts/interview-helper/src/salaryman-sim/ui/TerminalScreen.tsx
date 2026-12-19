import { useEffect, useRef, useState } from "react";
import { APP_LABEL, TERMINALS, type TermApp, type TermModel } from "../data/terminals";
import { isTyping } from "./typing";
import { netSites, DELIVERY_FEE, type NetSite } from "../data/net-sites";

/**
 * Sitting at a terminal (user, Dec 18): the desk is where people work, so the screen reaches every sim life function and
 * the widgets' work functions, in the terminal's own phosphor. Text apps run on the screen; the rest open their panels.
 */
export type TermInfo = { cash: number; bank: number; debt: number; hearts: string; time: string; floor: string; org: string | null; job: string | null; level: number; credit: number; btcFiat: number; priceIndex: number };
export type TermMessage = { title: string; shop: string; read?: boolean };
export type TermEvent = { title: string; at: string };

const SCREEN_APPS: TermApp[] = ["status", "messages", "calendar", "pablo", "market", "net"];

export function TerminalScreen({ model, info, messages, calendar, onOpen, onLink, onAsk, onClose }: {
  model: TermModel; info: TermInfo; messages: TermMessage[]; calendar: TermEvent[];
  /** apps that live in their own panels (suitcase, body, skills, standing, deals, money, map, classifieds, prime) */
  onOpen: (app: TermApp) => void;
  onLink: (site: NetSite) => void;
  onAsk: (q: string) => Promise<string>;
  onClose: () => void;
}) {
  const [app, setApp] = useState<TermApp>("status");
  const [sel, setSel] = useState(0);
  const [q, setQ] = useState("");
  const [log, setLog] = useState<Array<{ who: "you" | "pablo"; text: string }>>([]);
  const [busy, setBusy] = useState(false);
  const ink = model.ink;
  const apps = model.apps;
  const pick = (a: TermApp) => { if (SCREEN_APPS.includes(a)) setApp(a); else onOpen(a); };
  const keyRef = useRef({ sel, apps, pick });
  keyRef.current = { sel, apps, pick };
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (isTyping(e)) { if (e.key === "Escape") (e.target as HTMLElement).blur(); return; }
      const r = keyRef.current;
      if (e.key === "Escape") { onClose(); e.preventDefault(); return; }
      if (e.key === "ArrowDown" || e.key === "s" || e.key === "S") { setSel((i) => (i + 1) % r.apps.length); e.preventDefault(); }
      else if (e.key === "ArrowUp" || e.key === "w" || e.key === "W") { setSel((i) => (i + r.apps.length - 1) % r.apps.length); e.preventDefault(); }
      else if (e.key === "Enter" || e.key === "f" || e.key === "F") { r.pick(r.apps[r.sel]); e.preventDefault(); }
      else if (/^[1-9]$/.test(e.key) && r.apps[+e.key - 1]) { setSel(+e.key - 1); r.pick(r.apps[+e.key - 1]); e.preventDefault(); }
      e.stopPropagation();
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [onClose]);
  const ask = async () => {
    const text = q.trim(); if (!text || busy) return;
    setQ(""); setBusy(true); setLog((l) => [...l, { who: "you", text }]);
    const a = await onAsk(text);
    setLog((l) => [...l.slice(-20), { who: "pablo", text: a }]); setBusy(false);
  };
  const f = (n: number) => `ƒ${Math.round(n).toLocaleString()}`;
  const line = (a: string, b: string) => <div style={{ display: "flex", gap: 8 }}><span style={{ opacity: 0.7, minWidth: 110 }}>{a}</span><span>{b}</span></div>;
  const locked = TERMINALS.filter((m) => m.price > model.price).flatMap((m) => m.apps).filter((a, i, all) => !apps.includes(a) && all.indexOf(a) === i);
  return (
    <div data-ui-panel="" data-ui-modal="" data-testid="terminal-screen" style={{ position: "absolute", inset: "6% 4%", zIndex: 60, background: "#020402", color: ink, fontFamily: "ui-monospace, Menlo, monospace", fontSize: 13, border: `2px solid ${ink}`, borderRadius: 18, boxShadow: `0 0 24px ${model.glow}, inset 0 0 40px ${model.glow}`, display: "flex", flexDirection: "column", overflow: "hidden", textShadow: `0 0 6px ${model.glow}` }}>
      <div style={{ display: "flex", padding: "8px 14px", borderBottom: `1px solid ${ink}`, whiteSpace: "pre" }}>
        <span style={{ flex: 1 }}>{`▌${model.name} ── ${info.time} ── FLOOR ${info.floor}`}</span>
        <button type="button" onClick={onClose} style={{ color: ink, background: "#020402" }} data-testid="terminal-close">[ESC]</button>
      </div>
      <div style={{ display: "flex", flex: 1, minHeight: 0 }}>
        <div style={{ width: 170, borderRight: `1px solid ${ink}`, padding: "8px 0", overflowY: "auto" }}>
          {apps.map((a, i) => (
            <button key={a} type="button" onClick={() => { setSel(i); pick(a); }} data-testid={`terminal-app-${a}`}
              style={{ display: "block", width: "100%", textAlign: "left", padding: "3px 12px", background: i === sel ? ink : "#020402", color: i === sel ? "#020402" : ink, fontFamily: "inherit", fontSize: 12 }}>
              {`${i < 9 ? i + 1 : " "} ${APP_LABEL[a]}${SCREEN_APPS.includes(a) ? "" : " ›"}`}
            </button>
          ))}
          {locked.length > 0 && <div style={{ padding: "8px 12px", fontSize: 10, opacity: 0.45 }}>{`NOT ON THIS MODEL:\n`}{locked.map((a) => APP_LABEL[a]).join(" · ")}</div>}
        </div>
        <div style={{ flex: 1, padding: 14, overflowY: "auto", whiteSpace: "pre-wrap" }}>
          {app === "status" && (<>
            <div style={{ marginBottom: 8 }}>{`> ${model.tagline}`}</div>
            {line("HEARTS", info.hearts)}{line("CASH", f(info.cash))}{line("BANK", f(info.bank))}{info.debt > 0 && line("DEBT", f(info.debt))}
            {line("NET WORTH", f(info.cash + info.bank - info.debt))}{line("CREDIT", String(info.credit))}{line("LEVEL", String(info.level))}
            {line("WITH", info.org ? `${info.org}${info.job ? ` · ${info.job}` : ""}` : "NOBODY YET")}
            {(model.payBonus > 0 || model.xpBonus > 0) && line("AT THIS DESK", [model.payBonus ? `JOBS PAY +${Math.round(model.payBonus * 100)}%` : "", model.xpBonus ? `+${Math.round(model.xpBonus * 100)}% XP` : ""].filter(Boolean).join(" · "))}
          </>)}
          {app === "messages" && (messages.length ? messages.slice(0, 20).map((m, i) => <div key={i} style={{ opacity: m.read ? 0.6 : 1 }}>{`${m.read ? " " : "*"} ${m.shop.toUpperCase()} · ${m.title}`}</div>) : <div>{"> NO MESSAGES"}</div>)}
          {app === "calendar" && (calendar.length ? calendar.map((c, i) => <div key={i}>{`${new Date(c.at).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}  ${c.title}`}</div>) : <div>{"> NOTHING ON THE CALENDAR TODAY"}</div>)}
          {app === "market" && (<>
            {line("1 BITCOIN", f(info.btcFiat))}{line("PRICE LEVEL", `×${info.priceIndex.toFixed(3)}`)}
            <div style={{ marginTop: 8, opacity: 0.7 }}>{"> SHOP PRICES, RENT, WAGES AND FEES FOLLOW THE PRICE LEVEL."}</div>
          </>)}
          {app === "net" && (<>
            <div style={{ marginBottom: 8 }}>{"> TOWER NET · QUICK LINKS"}</div>
            {netSites().map((s) => (
              <button key={s.address} type="button" onClick={() => onLink(s)} data-testid={`terminal-link-${s.address}`}
                style={{ display: "block", width: "100%", textAlign: "left", padding: "3px 0", background: "#020402", color: ink, fontFamily: "inherit", fontSize: 12 }}>
                {`» ${s.address.padEnd(26)} ${s.name}`}
              </button>
            ))}
            <div style={{ marginTop: 8, opacity: 0.6 }}>{`> SHOP SITES DELIVER BY COURIER · +${Math.round(DELIVERY_FEE * 100)}%`}</div>
          </>)}
          {app === "pablo" && (<>
            {log.map((l, i) => <div key={i} style={{ marginBottom: 6 }}>{`${l.who === "you" ? ">" : "PABLO:"} ${l.text}`}</div>)}
            {busy && <div>{"PABLO: ..."}</div>}
            <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
              <span>{">"}</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); void ask(); } }} placeholder="ASK PABLO" data-testid="terminal-ask"
                style={{ flex: 1, background: "#020402", color: ink, border: "none", borderBottom: `1px solid ${ink}`, fontFamily: "inherit", fontSize: 13, outline: "none" }} />
            </div>
          </>)}
        </div>
      </div>
      <div style={{ padding: "4px 14px", borderTop: `1px solid ${ink}`, fontSize: 10, opacity: 0.7 }}>{"↑↓ PICK · ENTER OPEN · 1-9 · ESC LEAVE THE DESK"}</div>
    </div>
  );
}
