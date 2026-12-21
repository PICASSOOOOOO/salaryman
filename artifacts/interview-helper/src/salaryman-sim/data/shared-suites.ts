// Who holds which suite, shared by the whole city (user, Dec 17: one world). Suites other players hold are taken for
// everyone else (off the listings, their sign and directory line show the holder's name and logo).
import type { DrawnLogo } from "./player-brand";
import type { Piece } from "./build";
export type SuiteCard = { about: string; phone: string; access: "open" | "appointment" | "invite" };
export type HeldSuite = { slotId: string; name: string | null; logo: DrawnLogo | null; image: string | null; mine: boolean; layout: Piece[]; card: SuiteCard | null };
const base = () => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
const tz = () => -new Date().getTimezoneOffset();
/** Suites held by other players, refreshed from the server. */
export const othersHeld = new Map<string, HeldSuite>();
/** Your own suites as the city stores them (a guest may have set an office's fog there). */
export const mineHeld = new Map<string, Piece[]>();
/** Suites companies took themselves (user, Dec 21): which company, and whether you can run or give them up. */
export const companyHeld = new Map<string, { orgId: number; canRun: boolean; canGive: boolean }>();
/** The suite this device is working from right now (its own layout is drawn by the game, not from the city). */
let activeSlot = "";
export const setActiveSuite = (slotId: string) => { activeSlot = slotId; };
/** Offices assigned to you in anyone's suite ("slot:doorId"): their doors open for you. */
export const myOffices = new Set<string>();

export async function refreshSuites(): Promise<boolean> {
  try {
    const r = await fetch(`${base()}api/sim/world/suites?tz=${tz()}`, { credentials: "include" });
    if (!r.ok) return false;
    const j = (await r.json()) as { suites: Array<{ slotId: string; name: string | null; logo: string | null; image: string | null; layout: string | null; mine: boolean; card: SuiteCard | null; myOffices?: string[]; company?: { orgId: number; canRun: boolean; canGive: boolean } | null }> };
    othersHeld.clear();
    mineHeld.clear();
    myOffices.clear();
    companyHeld.clear();
    for (const s of j.suites) if (s.company) companyHeld.set(s.slotId, s.company);
    for (const s of j.suites) for (const d of s.myOffices ?? []) myOffices.add(`${s.slotId}:${d}`);
    for (const s of j.suites) if (s.mine || s.slotId === activeSlot) { try { mineHeld.set(s.slotId, s.layout ? (JSON.parse(s.layout) as Piece[]) : []); } catch { /* skip */ } }
    // your own suite while you work from a company one is drawn like anyone else's
    for (const s of j.suites) if (!s.mine || s.slotId !== activeSlot) {
      let layout: Piece[] = [];
      try { layout = s.layout ? (JSON.parse(s.layout) as Piece[]) : []; } catch { layout = []; }
      othersHeld.set(s.slotId, { ...s, logo: s.logo ? (JSON.parse(s.logo) as DrawnLogo) : null, layout });
    }
    loaded = true;
    return true;
  } catch { return false; }
}
let loaded = false;
/** True once the city's suites have been read at least once (so an empty list means none, not offline). */
export const suitesLoaded = () => loaded;
/** Tell the city this player holds a suite (name and logo for its sign). False if someone else already holds it. */
export async function holdSuite(slotId: string, name?: string, logo?: DrawnLogo, image?: string, layout: Piece[] = [], card?: SuiteCard, orgId?: number): Promise<boolean | null> {
  try {
    const r = await fetch(`${base()}api/sim/world/suites/hold`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slotId, name, logo: logo ? JSON.stringify(logo) : null, image, layout, card, orgId }) });
    if (r.status === 409) return false;
    return r.ok ? true : null;
  } catch { return null; }
}
export async function releaseSuite(): Promise<void> {
  try { await fetch(`${base()}api/sim/world/suites/release`, { method: "POST", credentials: "include" }); } catch { /* offline */ }
}

/** Free half hours at a suite (the holder's calendar, weekdays 9 to 5, the next five days). */
export async function suiteSlots(slotId: string): Promise<string[] | null> {
  try { const r = await fetch(`${base()}api/sim/world/suites/${slotId}/slots?tz=${tz()}`, { credentials: "include" }); return r.ok ? ((await r.json()) as { slots: string[] }).slots : null; } catch { return null; }
}
/** Leave a message or book a visit at another player's suite: it lands in their notifications and calendar. */
export async function visitSuite(slotId: string, kind: "message" | "appointment", text: string, at?: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const r = await fetch(`${base()}api/sim/world/suites/${slotId}/visit`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kind, text, at }) });
    if (r.ok) return { ok: true };
    const j = (await r.json().catch(() => ({}))) as { error?: string };
    return { ok: false, error: j.error ?? "The desk couldn't take it" };
  } catch { return { ok: false, error: "No connection" }; }
}
/** Waiting at a suite's front door (user, Dec 22): the front desk lets the team, booked visitors and (for an open
 *  suite) anyone in; otherwise it tells the holder if they are on the floor, or takes a message. */
export type WaitAnswer = { in: boolean; by?: "team" | "appointment" | "desk"; ringing?: boolean; desk?: boolean; error?: string };
export async function waitAtSuite(slotId: string): Promise<WaitAnswer> {
  try {
    const r = await fetch(`${base()}api/sim/world/suites/${slotId}/wait`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: "{}" });
    const j = (await r.json().catch(() => ({}))) as WaitAnswer;
    return r.ok ? j : { in: false, error: j.error ?? "Nobody came to the door" };
  } catch { return { in: false, error: "No connection" }; }
}

/** Private offices (user, Dec 21): ring a fogged office's bell, answer it from inside, or set the fog of the room you stand in. */
export async function officeCall(slotId: string, step: "ring" | "letin" | "fog" | "assign", body: Record<string, unknown>): Promise<{ ok: boolean; error?: string; heard?: number }> {
  try {
    const r = await fetch(`${base()}api/sim/world/suites/${slotId}/${step}`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = (await r.json().catch(() => ({}))) as { error?: string; heard?: number };
    return r.ok ? { ok: true, heard: j.heard } : { ok: false, error: j.error ?? "No answer" };
  } catch { return { ok: false, error: "No connection" }; }
}
/** Your team (everyone in your orgs), to hand offices to; and handing one over (null takes it back). */
export async function officeTeam(slotId: string): Promise<Array<{ pick: string; name: string }> | null> {
  try { const r = await fetch(`${base()}api/sim/world/suites/${slotId}/team?tz=${tz()}`, { credentials: "include" }); return r.ok ? ((await r.json()) as { team: Array<{ pick: string; name: string }> }).team : null; } catch { return null; }
}
export async function assignOffice(slotId: string, door: string, pick: string | null): Promise<{ ok: boolean; error?: string }> {
  return officeCall(slotId, "assign", { door, pick });
}

/** The company takes a free suite (paid from its account) or gives one up. */
export async function companySuite(orgId: number, step: "take" | "give", slotId: string, price = 0): Promise<{ ok: boolean; error?: string; balance?: number }> {
  try {
    const r = await fetch(`${base()}api/sim/world/org/${orgId}/suites/${step}`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ slotId, price }) });
    const j = (await r.json().catch(() => ({}))) as { error?: string; balance?: number };
    return r.ok ? { ok: true, balance: j.balance } : { ok: false, error: j.error ?? "The bank said no" };
  } catch { return { ok: false, error: "No connection" }; }
}
