/**
 * The live elevators (user, Dec 19: "live with whoever activated the elevator, just like a real elevator system"): the
 * city server dispatches the six cars (api-server lib/sim-elevators.ts) and every client draws the same plan. This keeps
 * the latest plan and the clock offset to the server, and says where a car is, whether its doors are open and who is
 * in it at any moment. With no plan (offline) the panel and the floor indicators fall back to the old clock sweep.
 */
import type { CarId } from "./transit";

export type Rider = { id: string; name: string; look?: "boy" | "girl" };
export type Stop = { floor: string; arrive: number; depart: number; on: Rider[]; off: Rider[] };
export type CarPlan = { rest: string; restSince: number; stops: Stop[] };
export const TRAVEL_MS = 2500;
const fl = (f: string) => Number.parseInt(f, 10) || 1;
const pad = (n: number) => String(Math.max(1, Math.round(n))).padStart(2, "0");

let PLANS: Record<string, CarPlan> | null = null;
let OFFSET = 0; // server clock minus ours
let ME = "";
const listeners = new Set<() => void>();
export const liveNow = () => Date.now() + OFFSET;
export const myRiderId = () => ME;
export const hasLive = () => PLANS !== null;
export function onElevators(fn: () => void) { listeners.add(fn); return () => { listeners.delete(fn); }; }
function take(j: { now?: number; me?: string; cars?: Record<string, CarPlan> }) {
  if (typeof j.now === "number") OFFSET = j.now - Date.now();
  if (j.me) ME = j.me;
  if (j.cars) PLANS = j.cars;
  listeners.forEach((f) => f());
}
const base = () => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
export async function loadElevators(): Promise<boolean> {
  try { const r = await fetch(`${base()}api/sim/world/elevators`, { credentials: "include" }); if (!r.ok) return false; take(await r.json()); return true; } catch { return false; }
}
export async function callElevator(from: string, to: string, look: "boy" | "girl" = "boy"): Promise<{ car: CarId; board: number; arrive: number } | null> {
  try {
    const r = await fetch(`${base()}api/sim/world/elevators/call`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ from, to, look }) });
    if (!r.ok) return null;
    const j = await r.json();
    take(j);
    return { car: j.car, board: j.board, arrive: j.arrive };
  } catch { return null; }
}
export function cancelElevator(car: CarId) {
  void fetch(`${base()}api/sim/world/elevators/cancel`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ car }) }).catch(() => {});
}

export type LiveState = { floorId: string; pos: number; doorsOpen: boolean; moving: boolean; direction: "up" | "down" };
/** Where a car is at server time `t` (pos is the floor as a number, fractional while it moves). */
export function liveCar(car: CarId, t = liveNow(), plans = PLANS): LiveState | null {
  const p = plans?.[car];
  if (!p) return null;
  let at = fl(p.rest), since = p.restSince, dir: "up" | "down" = "up";
  for (const s of p.stops) {
    const to = fl(s.floor);
    const start = Math.max(since, s.arrive - Math.abs(to - at) * TRAVEL_MS);
    if (t < start) return { floorId: pad(at), pos: at, doorsOpen: false, moving: false, direction: dir };
    if (t < s.arrive) {
      const k = (t - start) / Math.max(1, s.arrive - start);
      const pos = at + (to - at) * k;
      return { floorId: pad(pos), pos, doorsOpen: false, moving: true, direction: to >= at ? "up" : "down" };
    }
    if (t < s.depart) return { floorId: s.floor, pos: to, doorsOpen: true, moving: false, direction: dir };
    dir = to >= at ? "up" : "down";
    at = to; since = s.depart;
  }
  return { floorId: pad(at), pos: at, doorsOpen: false, moving: false, direction: dir };
}
/** Seconds until the car's doors next open at `floorId` (0 while they are open there), or Infinity. */
export function liveEta(car: CarId, floorId: string, t = liveNow()): number {
  const p = PLANS?.[car];
  if (!p) return Infinity;
  for (const s of p.stops) if (s.floor === floorId && s.depart > t) return Math.max(0, (s.arrive - t) / 1000);
  const st = liveCar(car, t);
  return st && st.floorId === floorId && !st.moving ? 0 : Infinity;
}
/** Who is in the car at time `t` (players who boarded at a stop already reached and haven't got off yet). */
export function aboard(car: CarId, t = liveNow()): Rider[] {
  const p = PLANS?.[car];
  if (!p) return [];
  const inside = new Map<string, Rider>();
  for (const s of p.stops) {
    if (s.arrive > t) break;
    for (const r of s.off) inside.delete(r.id);
    if (s.depart <= t || s.arrive <= t) for (const r of s.on) inside.set(r.id, r);
  }
  return [...inside.values()];
}
/** The stops a car makes between two moments (for the ride screen: who gets on and off on the way). */
export const stopsBetween = (car: CarId, t0: number, t1: number) => (PLANS?.[car]?.stops ?? []).filter((s) => s.arrive > t0 && s.arrive < t1);
