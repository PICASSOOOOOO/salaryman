/**
 * The secretary as PABLO AI for your office (user, Dec 18: "the secretary should be a slow automatic sequence if you have
 * the PABLO PRIME automation package, so she can act as the PABLO AI specifically for your office; things can get done
 * and some things cost fiat, just like in the real world"). Requests go on her desk queue; she works one at a time, at
 * a desk pace (never under a minute and a half), through the app's own PABLO agent (`POST /api/pablo/agent/run`), so
 * the work is real. Each finished request is billed to the office.
 *
 * Memos (user: "if I want something memoed or copied and sent to other businesses we want it physically taken over
 * there, like in the old days; the internet in this universe is very rudimentary"): a memo to another suite is typed,
 * handed to a courier, walked to that door and only then delivered (it lands in the holder's notifications).
 */
export type DeskTask = { id: string; kind: "task" | "memo"; text: string; to?: string; toName?: string; at: number; status: "queued" | "working" | "done" | "failed" | "out"; result?: string; doneAt?: number; cost: number };
export const TASK_FIAT = 400, MEMO_FIAT = 60; // raised Dec 19 to cover the ElevenLabs voices
export const MIN_WORK_MS = 90_000;
const KEY = "salaryman.secretary";
export function loadDesk(): DeskTask[] {
  try { const r = JSON.parse(localStorage.getItem(KEY) ?? "[]") as unknown; return Array.isArray(r) ? (r as DeskTask[]).slice(-30) : []; } catch { return []; }
}
export function saveDesk(t: DeskTask[]): void { try { localStorage.setItem(KEY, JSON.stringify(t.slice(-30))); } catch { /* private mode */ } }
const base = () => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
/** Ask the office's PABLO to do it. */
export async function runDeskTask(text: string, office: string): Promise<{ ok: boolean; summary: string }> {
  try {
    const goal = `You are the front-desk secretary of ${office}, working for the owner. Handle this request as their PABLO assistant and report back in two or three short sentences: ${text}`;
    const r = await fetch(`${base()}api/pablo/agent/run`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ goal }) });
    if (!r.ok) return { ok: false, summary: r.status === 429 ? "PABLO is swamped. I'll try that again later." : "I couldn't get through to PABLO." };
    const j = (await r.json()) as { run?: { status?: string; summary?: string } };
    return { ok: j.run?.status === "done", summary: j.run?.summary ?? "Done." };
  } catch { return { ok: false, summary: "The line to PABLO is down." }; }
}

/** A question typed at a terminal's PABLO AI line (the app's own PABLO, the same memory). */
export async function askPablo(q: string): Promise<string> {
  try {
    const r = await fetch(`${base()}api/pablo/agent/run`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ goal: `Answer briefly, in two or three sentences, as PABLO on an office terminal: ${q}` }) });
    if (!r.ok) return r.status === 429 ? "Swamped. Try me again in a minute." : "The line is down.";
    const j = (await r.json()) as { run?: { summary?: string } };
    return j.run?.summary ?? "Done.";
  } catch { return "The line is down."; }
}
