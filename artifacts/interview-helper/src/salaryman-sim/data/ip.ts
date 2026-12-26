/**
 * Stolen ideas (user, Dec 22: "business has many sides: scams, crime, the mafia, theft, lawsuits, stolen IP, heists";
 * "corporate espionage"). Part of OFFICE POLITICS. What you have that is worth copying is a HUSTLE business that works: a
 * rival clones it and eats into what it makes for three days, unless you registered it, or take them to SHADOW COURT and win.
 * It works both ways: you can copy a tower shop's agent for two good days, and they can take you to court for it.
 * The hour and the agent decide, so every device sees the same thing.
 */
import { agentLevel, type HustleAgent } from "./hustle";
import { TRADES } from "./trades";
import type { Case } from "./lawsuit";

export const REGISTER_PRICE = 1200;
export const COPIED_MS = 3 * 86_400_000, COPYING_MS = 2 * 86_400_000;
/** What a copycat leaves you, and what a copied idea adds, on every hour that makes money. */
export const COPIED_CUT = 0.35, COPYING_GAIN = 0.3;
/** Nobody copies an idea before it has proved itself. */
export const WORTH_COPYING = 3;
export const STOLEN_IP = "STOLEN IP", COPIED_THEM = "COPYING A PRODUCT";
const PER_HOUR = 0.02, REGISTERED = 0.2, CAUGHT = 0.025;

function hash(s: string): number { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15; return (h >>> 0) / 4294967296; }
const SHOPS = Object.keys(TRADES).filter((t) => t !== "Black Market" && t !== "Law Office");
export const copycatFor = (id: string, hour: number): string => SHOPS[Math.floor(hash(`cat:${id}:${hour}`) * SHOPS.length)];

export type IpEvent = { kind: "copied" | "faded" | "stopped" | "sued" | "over"; agent: HustleAgent; shop: string };
const inCourtOver = (past: readonly Case[], since: number) => past.some((c) => c.side === "plaintiff" && c.claim === STOLEN_IP && (c.outcome === "won" || c.outcome === "settled") && c.filedAt >= since);

/** Someone clones this business now (a copycat's own move, or a spy who walked out with the plans). */
export const copyIt = (a: HustleAgent, shop: string, now: number): HustleAgent => ({ ...a, copied: { shop, since: now, until: now + COPIED_MS, ...(a.registered ? { proof: true } : {}) } });
/** The business a thief would take first: the best earner nobody has registered or copied. */
export const bestToSteal = (agents: readonly HustleAgent[]): HustleAgent | undefined => agents.filter((a) => !a.paused && !a.copied && !a.registered && agentLevel(a.hours) >= WORTH_COPYING).sort((x, y) => y.earned - x.earned)[0];

/** Looks at every business once an hour: who gets copied, whose copycat gives up or lost in court, and whether you're caught copying. */
export function ipTick(agents: HustleAgent[], now: number, past: readonly Case[] = []): { agents: HustleAgent[]; events: IpEvent[] } {
  const hour = Math.floor(now / 3_600_000), events: IpEvent[] = [];
  let changed = false;
  const next = agents.map((a) => {
    let b = a;
    if (b.copied && inCourtOver(past, b.copied.since)) { events.push({ kind: "stopped", agent: a, shop: b.copied.shop }); b = { ...b, copied: undefined }; }
    else if (b.copied && now >= b.copied.until) { events.push({ kind: "faded", agent: a, shop: b.copied.shop }); b = { ...b, copied: undefined }; }
    if (b.copying && now >= b.copying.until) { events.push({ kind: "over", agent: a, shop: b.copying.shop }); b = { ...b, copying: undefined }; }
    if (b.ipHour !== hour) {
      // the first look only starts the clock, so opening the game never lands a surprise by itself
      const fresh = b.ipHour === undefined; b = { ...b, ipHour: hour };
      if (!fresh && !b.paused && !b.copied && !a.copied && agentLevel(b.hours) >= WORTH_COPYING && hash(`ip:${b.id}:${hour}`) < PER_HOUR * (b.registered ? REGISTERED : 1)) { const shop = copycatFor(b.id, hour); b = copyIt(b, shop, now); events.push({ kind: "copied", agent: b, shop }); }
      if (!fresh && b.copying && !b.copying.sued && hash(`caught:${b.id}:${hour}`) < CAUGHT) { b = { ...b, copying: { ...b.copying, sued: true } }; events.push({ kind: "sued", agent: b, shop: b.copying!.shop }); }
    }
    if (b !== a) changed = true;
    return b;
  });
  return { agents: changed ? next : agents, events };
}
/** What you can ask for: about what three days of a copycat cost, never pocket change. */
export const ipDamages = (a: HustleAgent): number => Math.min(25_000, Math.max(1500, Math.round((a.earned * 0.4) / 100) * 100));
/** DOG-EAR BOOKS' but NIGHT OWL CAFE'S. */
export const possessive = (name: string): string => `${name}${/s$/i.test(name) ? "'" : "'S"}`;
/** How long is left, in words. */
export const leftWords = (until: number, now: number): string => { const h = Math.max(1, Math.ceil((until - now) / 3_600_000)); return h > 24 ? `${Math.ceil(h / 24)} DAYS LEFT` : `${h}H LEFT`; };
