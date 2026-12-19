/**
 * Suite parking (user, Dec 19: "a parking area that opens from the outside but only is authorized for my vehicles or
 * guest vehicles; they passcode or pass"). The garage door's lock key carries a hash of the owner's guest code, so the
 * shared layout lets every client lock it without ever holding the code itself: the owner always has the key, and a
 * guest who types the right code at the door gets it too (kept on their device).
 */
export const PARK_CODE_KEY = "salaryman.suite.parkCode";
const GUEST_KEYS = "salaryman.sim.gateKeys";
const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
export const newParkCode = () => String(1000 + Math.floor(Math.random() * 9000));
export function loadParkCode(): string {
  try { const v = localStorage.getItem(PARK_CODE_KEY); if (v && /^\d{4}$/.test(v)) return v; const c = newParkCode(); localStorage.setItem(PARK_CODE_KEY, c); return c; } catch { return "0000"; }
}
export function saveParkCode(code: string): void { try { localStorage.setItem(PARK_CODE_KEY, code); } catch { /* private mode */ } }
/** The garage door's lock key for a suite and code. */
export const gateKey = (slotId: string, code: string) => `garage:${slotId}:${hash(`${slotId}|${code}`)}`;
/** Whether a typed code opens this gate. */
export const codeOpens = (gate: string, code: string) => { const m = /^garage:(\d{2}-\d{2}):/.exec(gate); return !!m && gateKey(m[1], code) === gate; };
export function loadGuestKeys(): string[] { try { const v = JSON.parse(localStorage.getItem(GUEST_KEYS) ?? "[]"); return Array.isArray(v) ? v.filter((k) => typeof k === "string").slice(0, 40) : []; } catch { return []; } }
export function addGuestKey(k: string): void { try { const v = loadGuestKeys(); if (!v.includes(k)) localStorage.setItem(GUEST_KEYS, JSON.stringify([...v, k].slice(-40))); } catch { /* private mode */ } }
