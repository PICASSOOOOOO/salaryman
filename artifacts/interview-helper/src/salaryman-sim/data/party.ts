// Your party on the city's server (user, Dec 23): who is in it, the quest it is on, and who is asking you to join one.
import type { Act, Run } from "./quests";
export type PartyMember = { id: string; name: string; me: boolean; floor: string | null };
export type PartyView = { id: string; lead: boolean; leader: string; members: PartyMember[]; asked: string[]; run: Run | null };
export type PartyInvite = { party: string; from: string };
const base = () => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
/** the server's clock less ours: a party shares one clock */
let skew = 0;
export const partyNow = () => Date.now() + skew;
type Reply = { ok: boolean; party?: PartyView | null; error?: string };
export async function loadParty(): Promise<{ party: PartyView | null; invites: PartyInvite[] } | null> {
  try { const r = await fetch(`${base()}api/sim/world/party`, { credentials: "include" }); if (!r.ok) return null; const j = (await r.json()) as { now: number; party: PartyView | null; invites: PartyInvite[] }; if (typeof j?.now !== "number") return null; skew = j.now - Date.now(); return j; } catch { return null; }
}
async function step(name: string, body: unknown = {}): Promise<Reply> {
  try {
    const r = await fetch(`${base()}api/sim/world/party/${name}`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = (await r.json().catch(() => ({}))) as { party?: PartyView | null; error?: string };
    return r.ok ? { ok: true, party: j.party } : { ok: false, error: j.error ?? "THE CITY DIDN'T ANSWER" };
  } catch { return { ok: false, error: "NO CONNECTION" }; }
}
export const inviteTo = (who: { to?: string; name?: string }) => step("invite", who);
export const answerInvite = (party: string, ok: boolean) => step("answer", { party, ok });
export const leaveParty = () => step("leave");
export const startPartyQuest = (quest: string, stages: number) => step("quest", { quest, stages });
export const partyAct = (a: Act) => step("act", a);
