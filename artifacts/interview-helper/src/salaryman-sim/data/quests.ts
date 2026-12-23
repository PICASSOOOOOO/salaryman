/**
 * QUESTS (user, Dec 23: "quests are very difficult and can hold upwards of 50K+"; "if people do missions together they all
 * get paid"). Five long jobs across the tower, each paying ƒ50,000 to ƒ120,000 to every single person in the party. They are
 * meant to be failed: every step has a clock, some need two people in two places at once (or one person on something fast),
 * and somebody always comes to stop you. A quest is a list of steps; this file is the list and the rules, the world part is
 * in the widget, and in a party the run lives on the city's server (api-server lib/sim-party.ts) with the same rules.
 */
import { basementRooms, type LowerBasement } from "./basements";
import { DOCK_GATE } from "./dock";
import { FAMILY_FLOOR, FAMILY_TABLE } from "./family";
import { PLATE, unitGeom } from "./tower-floors";
import { X, Y } from "./plate-cuts";

export type Place = { x: number; y: number; name: string };
/** use: do it. code: a terminal wants an answer. many: all of them, inside `within` seconds. hold: stand there `secs` seconds
 *  while they come for you. quiet: reach it unseen. exit: get there. */
export type Stage = { kind: "use" | "code" | "many" | "hold" | "quiet" | "exit"; floor: string; at: Place[]; text: string; limit: number; within?: number; secs?: number; foes?: number; waves?: number; foe?: { name: string; hp: number } };
export type Quest = { id: string; name: string; pay: number; xp: number; giver: string; pitch: string; standing: Record<string, number>; crime?: boolean; vault?: boolean; stages: Stage[] };

const room = (f: LowerBasement, name: string, dx = 0, dy = 0): Place => { const r = basementRooms(f).find((q) => q.name === name)!; return { x: Math.floor((r.x0 + r.x1) / 2) + dx, y: Math.floor((r.y0 + r.y1) / 2) + dy, name }; };
const bank = unitGeom(6, PLATE.lobbyEdges);
const gate: Place = { x: Math.floor((DOCK_GATE.x0 + DOCK_GATE.x1) / 2), y: DOCK_GATE.y - 5, name: "THE DOCK GATE" };
const GUARD = { name: "A Vault Guard", hp: 14 }, LOOTER = { name: "A Looter", hp: 14 }, JAILER = { name: "A Jailer", hp: 18 };

export const QUESTS: readonly Quest[] = [
  { id: "lights-out", name: "LIGHTS OUT", pay: 50_000, xp: 400, giver: "B5 POWER STATION", pitch: "All four generators just died and the tower is on batteries. Bring it back before they run out.", standing: { citizens: 12 }, stages: [
    { kind: "many", floor: "B5", at: [room("B5", "GENERATOR HALL A"), room("B5", "GENERATOR HALL B"), room("B5", "GENERATOR HALL C"), room("B5", "GENERATOR HALL D")], within: 40, limit: 300, text: "START ALL FOUR GENERATORS WITHIN 40 SECONDS OF EACH OTHER" },
    { kind: "code", floor: "B5", at: [room("B5", "CONTROL ROOM")], limit: 100, text: "UNLOCK THE CONTROL ROOM TERMINAL" },
    { kind: "many", floor: "B5", at: [room("B5", "SWITCHGEAR"), room("B5", "POWER EXPORT DESK")], within: 24, limit: 150, text: "THROW BOTH BREAKERS WITHIN 24 SECONDS · OPPOSITE ENDS OF THE FLOOR" },
    { kind: "hold", floor: "B5", at: [room("B5", "FUEL TANKS")], secs: 60, foes: 1, waves: 3, foe: LOOTER, limit: 240, text: "GUARD THE FUEL TANKS WHILE THE LOAD COMES UP" },
  ] },
  { id: "bad-water", name: "BAD WATER", pay: 60_000, xp: 450, giver: "B6 WATER & PLUMBING", pitch: "Something is in the tanks and it's four minutes from every tap in the building.", standing: { citizens: 14 }, stages: [
    { kind: "many", floor: "B6", at: [room("B6", "PUMP HALL A"), room("B6", "PUMP HALL B"), room("B6", "FILTRATION"), room("B6", "VALVE ROOM"), room("B6", "WATER TANKS")], within: 60, limit: 270, text: "SHUT ALL FIVE VALVES WITHIN 60 SECONDS" },
    { kind: "use", floor: "B6", at: [room("B6", "WATER LAB")], limit: 45, text: "RUN THE SAMPLE TO THE WATER LAB" },
    { kind: "code", floor: "B6", at: [room("B6", "CONTROL ROOM")], limit: 90, text: "SET THE FLUSH AT THE CONTROL ROOM TERMINAL" },
    { kind: "hold", floor: "B6", at: [room("B6", "TREATMENT")], secs: 75, foes: 1, waves: 3, foe: { name: "The One Who Did It", hp: 15 }, limit: 240, text: "HOLD THE TREATMENT ROOM UNTIL IT RUNS CLEAR" },
  ] },
  { id: "cold-file", name: "COLD FILE", pay: 75_000, xp: 550, giver: "JIRO'S FAMILY", pitch: "There is a file in the evidence store with a name in it. The family would like it not to be.", standing: { yakuza: 18, suits: -15 }, crime: true, stages: [
    { kind: "quiet", floor: "B2", at: [room("B2", "SECURITY OFFICE")], foes: 3, foe: JAILER, limit: 300, text: "TAKE THE KEYS FROM THE SECURITY OFFICE · DON'T BE SEEN" },
    { kind: "many", floor: "B2", at: [room("B2", "EVIDENCE STORE"), room("B2", "EMERGENCY COMMS")], within: 14, limit: 120, text: "CUT THE ALARM AND OPEN THE LOCKER WITHIN 14 SECONDS" },
    { kind: "code", floor: "B2", at: [room("B2", "CASE FILES")], limit: 90, text: "WIPE THE COPY AT THE CASE FILES TERMINAL" },
    { kind: "exit", floor: FAMILY_FLOOR, at: [{ x: FAMILY_TABLE.x, y: FAMILY_TABLE.y + 3, name: "JIRO'S TABLE" }], limit: 200, text: "BRING THE FILE TO JIRO'S TABLE ON FLOOR 09" },
  ] },
  { id: "more-human", name: "MORE HUMAN", pay: 90_000, xp: 700, giver: "THE REPLICANTS", pitch: "They are holding one of us for parts. Get them to the dock. There is a truck, and it won't wait.", standing: { replicants: 25, suits: -18 }, crime: true, stages: [
    { kind: "quiet", floor: "B2", at: [room("B2", "HOLDING")], foes: 4, foe: JAILER, limit: 300, text: "REACH THE HOLDING CELLS · DON'T BE SEEN" },
    { kind: "code", floor: "B2", at: [room("B2", "HOLDING", 3, 2)], limit: 80, text: "OPEN THE CELL" },
    { kind: "many", floor: "B2", at: [room("B2", "CELL BLOCK A"), room("B2", "COLLECTIONS DIRECTOR")], within: 28, limit: 120, text: "DROP BOTH GATES WITHIN 28 SECONDS" },
    { kind: "hold", floor: "B1", at: [gate], secs: 80, foes: 2, waves: 3, foe: { name: "One Of Pablo's Suits", hp: 15 }, limit: 330, text: "HOLD THE DOCK GATE UNTIL THE TRUCK IS AWAY" },
  ] },
  { id: "ombra-job", name: "THE OMBRA JOB", pay: 120_000, xp: 1000, giver: "A QUIET SELLER", pitch: "Everybody walks past that vault. Four people could walk out of it.", standing: { yakuza: 12, suits: -30, citizens: -10 }, crime: true, vault: true, stages: [
    { kind: "code", floor: "B5", at: [room("B5", "LOG OFFICE")], limit: 270, text: "TAKE THE BANK'S ALARM OFF THE GRID · B5 LOG OFFICE" },
    { kind: "many", floor: "01", at: [{ x: X(40), y: Y(60), name: "THE WEST ALARM BOX" }, { x: X(188), y: Y(60), name: "THE EAST ALARM BOX" }], within: 25, limit: 200, text: "CUT BOTH ALARM BOXES WITHIN 25 SECONDS · WEST AND EAST SERVICE WALKWAYS" },
    { kind: "code", floor: "01", at: [{ x: bank.x1 - 13, y: bank.doorY, name: "THE CAGE" }], limit: 100, text: "INSIDE THE VAULT: OPEN THE CAGE" },
    { kind: "hold", floor: "01", at: [{ x: bank.x0 + 15, y: bank.doorY, name: "THE GOLD" }], secs: 90, foes: 2, waves: 4, foe: GUARD, limit: 260, text: "LOAD THE GOLD · THEY KNOW YOU'RE IN HERE" },
    { kind: "exit", floor: "B1", at: [gate], limit: 150, text: "OUT THROUGH THE DOCK GATE · SERVICE ELEVATOR AT THE BACK" },
  ] },
];
export const questById = (id: string) => QUESTS.find((q) => q.id === id);

export type Run = { key: string; quest: string; stages: number; startedAt: number; stage: number; stageAt: number; used: Record<string, number>; held: number; beatAt: number; state: "on" | "done" | "failed"; why?: string; /** only in a party: whether you were in from the start, and who gets paid */ mine?: boolean; names?: string[] };
export type Act = { kind: "use" | "beat" | "next" | "fail" | "penalty"; stage: number; key?: string; why?: string; secs?: number };
export const newRun = (q: Quest, now: number): Run => ({ key: `solo:${q.id}:${now.toString(36)}`, quest: q.id, stages: q.stages.length, startedAt: now, stage: 0, stageAt: now, used: {}, held: 0, beatAt: 0, state: "on" });
/** Alone, the run is kept here with the server's rules. */
export function act(r: Run, a: Act, now: number): Run {
  if (r.state !== "on" || a.stage !== r.stage) return r;
  if (a.kind === "use" && a.key) return { ...r, used: { ...r.used, [a.key]: now } };
  if (a.kind === "beat") return now - r.beatAt < 1900 ? r : { ...r, held: r.held + 2, beatAt: now };
  if (a.kind === "penalty") return { ...r, stageAt: r.stageAt - Math.min(120, Math.max(0, a.secs ?? 0)) * 1000 };
  if (a.kind === "fail") return { ...r, state: "failed", why: a.why };
  if (a.kind === "next") return r.stage + 1 >= r.stages ? { ...r, state: "done" } : { ...r, stage: r.stage + 1, stageAt: now, used: {}, held: 0, beatAt: 0 };
  return r;
}
export const timeLeft = (st: Stage, r: Run, now: number) => Math.max(0, st.limit - (now - r.stageAt) / 1000);
/** The things done in time: with a window, one done too long before the latest has slipped back. */
export function standingUses(st: Stage, r: Run): string[] {
  const all = Object.entries(r.used), last = Math.max(0, ...all.map(([, t]) => t));
  return all.filter(([, t]) => !st.within || last - t <= st.within * 1000).map(([k]) => k);
}
/** Seconds before the first of them slips, or null when nothing is running. */
export function windowLeft(st: Stage, r: Run, now: number): number | null {
  if (!st.within) return null;
  const t = standingUses(st, r).map((k) => r.used[k]); if (!t.length || t.length >= st.at.length) return null;
  return st.within - (now - Math.min(...t)) / 1000;
}
export function stageDone(st: Stage, r: Run): boolean {
  if (st.kind === "hold") return r.held >= (st.secs ?? 0);
  return standingUses(st, r).length >= (st.kind === "many" ? st.at.length : 1);
}
/** Which wave should have come by now: the first at once, the rest spread over the hold. */
export const wavesDue = (st: Stage, r: Run): number => (st.kind === "hold" && r.held > 0 ? Math.min(st.waves ?? 0, 1 + Math.floor((r.held / Math.max(1, st.secs ?? 1)) * (st.waves ?? 0))) : 0);
/** How near a sentry can be before they notice: far if you walk, close if you sneak. */
export const SEEN_WALKING = 9, SEEN_SNEAKING = 2.5, SEEN_COST = 60;

// a finished quest closes the board for half a day; a failed one can be tried again in twenty minutes
export const REST_MS = 12 * 3_600_000, RETRY_MS = 20 * 60_000;
const KEY = "salaryman.sim.quests";
export type QuestLog = { doneAt: number; done: Record<string, number>; failedAt: Record<string, number>; paid: string[]; run: Run | null };
export function loadQuests(): QuestLog {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<QuestLog> | null; return { doneAt: Number(v?.doneAt) || 0, done: v?.done ?? {}, failedAt: v?.failedAt ?? {}, paid: Array.isArray(v?.paid) ? v!.paid! : [], run: v?.run && questById(v.run.quest) ? v.run : null }; } catch { return { doneAt: 0, done: {}, failedAt: {}, paid: [], run: null }; }
}
export function saveQuests(l: QuestLog): void { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* blocked */ } }
/** When you can take this one, 0 for now. */
export function opensAt(l: QuestLog, id: string, now: number): number {
  const t = Math.max(l.doneAt ? l.doneAt + REST_MS : 0, l.failedAt[id] ? l.failedAt[id] + RETRY_MS : 0);
  return t > now ? t : 0;
}
