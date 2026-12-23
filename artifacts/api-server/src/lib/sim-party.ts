/**
 * SALARYMAN: parties (user, Dec 23: "there needs to be a party system, so if people do missions together they all get
 * paid"). Up to four players of one city, a leader, and one quest at a time that everyone in the party works on together:
 * whoever does a step does it for all. The game on each device knows what the steps are; this keeps who is in, how far they
 * are and the one clock they share. Kept in memory, like presence and the elevators.
 */
export const PARTY_MAX = 4;
const INVITE_MS = 2 * 60_000, GONE_MS = 3 * 60_000, BEAT_MS = 1900;
/** No quest can honestly be finished faster than this. */
export const QUEST_MIN_MS = 90_000;
export type Run = { key: string; quest: string; stages: number; startedAt: number; stage: number; stageAt: number; used: Record<string, number>; held: number; beatAt: number; state: "on" | "done" | "failed"; why?: string; roster: string[] };
export type Member = { userId: string; name: string; seen: number };
export type Party = { id: string; city: string; leader: string; members: Member[]; invites: Map<string, { name: string; at: number }>; run: Run | null };
export type Act = { kind: "use" | "beat" | "next" | "fail" | "penalty"; stage: number; key?: string; why?: string; secs?: number };

const PARTIES = new Map<string, Party>(), OF = new Map<string, string>();
let serial = 0;
export function resetParties(): void { PARTIES.clear(); OF.clear(); }
export const partyOf = (userId: string): Party | null => PARTIES.get(OF.get(userId) ?? "") ?? null;
export function prune(p: Party, now: number): void {
  for (const m of [...p.members]) if (now - m.seen > GONE_MS) leave(m.userId);
  for (const [id, i] of p.invites) if (now - i.at > INVITE_MS) p.invites.delete(id);
}
export function touch(userId: string, now: number): Party | null {
  const p = partyOf(userId); if (!p) return null;
  const m = p.members.find((x) => x.userId === userId); if (m) m.seen = now;
  prune(p, now); return partyOf(userId);
}
export const invitesFor = (userId: string, now: number): Party[] => [...PARTIES.values()].filter((p) => { const i = p.invites.get(userId); return !!i && now - i.at <= INVITE_MS; });
export function invite(city: string, from: { id: string; name: string }, to: { id: string; name: string }, now: number): { party?: Party; error?: string } {
  if (from.id === to.id) return { error: "THAT'S YOU" };
  if (partyOf(to.id)) return { error: `${to.name} IS IN A PARTY ALREADY` };
  let p = touch(from.id, now);
  if (!p) { p = { id: `pt${++serial}-${now.toString(36)}`, city, leader: from.id, members: [{ userId: from.id, name: from.name, seen: now }], invites: new Map(), run: null }; PARTIES.set(p.id, p); OF.set(from.id, p.id); }
  if (p.members.length + p.invites.size >= PARTY_MAX && !p.invites.has(to.id)) return { error: `A PARTY IS ${PARTY_MAX} AT MOST` };
  p.invites.set(to.id, { name: to.name, at: now });
  return { party: p };
}
export function answer(partyId: string, who: { id: string; name: string }, ok: boolean, now: number): { party?: Party; error?: string } {
  const p = PARTIES.get(partyId), i = p?.invites.get(who.id);
  if (!p || !i || now - i.at > INVITE_MS) return { error: "THAT INVITATION HAS PASSED" };
  p.invites.delete(who.id);
  if (!ok) return { party: p };
  if (partyOf(who.id)) return { error: "LEAVE YOUR PARTY FIRST" };
  if (p.members.length >= PARTY_MAX) return { error: "THE PARTY IS FULL" };
  p.members.push({ userId: who.id, name: who.name, seen: now }); OF.set(who.id, p.id);
  return { party: p };
}
/** Leaving mid-quest gives up your share; the next in line leads; a party of nobody is gone. */
export function leave(userId: string): Party | null {
  const p = partyOf(userId); if (!p) return null;
  p.members = p.members.filter((m) => m.userId !== userId); OF.delete(userId);
  if (p.run?.state === "on") p.run.roster = p.run.roster.filter((u) => u !== userId);
  if (!p.members.length) PARTIES.delete(p.id); else if (p.leader === userId) p.leader = p.members[0].userId;
  return p;
}
export function startQuest(userId: string, quest: string, stages: number, now: number): { party?: Party; error?: string } {
  const p = touch(userId, now);
  if (!p) return { error: "NO PARTY" };
  if (p.leader !== userId) return { error: "ONLY THE LEADER STARTS A QUEST" };
  if (p.run?.state === "on") return { error: "ONE QUEST AT A TIME" };
  p.run = { key: `${p.id}:${now.toString(36)}`, quest, stages, startedAt: now, stage: 0, stageAt: now, used: {}, held: 0, beatAt: 0, state: "on", roster: p.members.map((m) => m.userId) };
  return { party: p };
}
/** One change to the run. Anything about a stage that has passed is ignored, so two people finishing a step at once is fine. */
export function act(userId: string, a: Act, now: number): { party?: Party; changed: boolean } {
  const p = touch(userId, now), r = p?.run;
  if (!p || !r || r.state !== "on" || a.stage !== r.stage || !r.roster.includes(userId)) return { party: p ?? undefined, changed: false };
  if (a.kind === "use" && a.key) r.used[a.key] = now;
  else if (a.kind === "beat") { if (now - r.beatAt < BEAT_MS) return { party: p, changed: false }; r.held += 2; r.beatAt = now; }
  else if (a.kind === "penalty") r.stageAt -= Math.min(120, Math.max(0, a.secs ?? 0)) * 1000;
  else if (a.kind === "fail") { r.state = "failed"; r.why = a.why; }
  else if (a.kind === "next") {
    if (r.stage + 1 >= r.stages) { if (now - r.startedAt < QUEST_MIN_MS) return { party: p, changed: false }; r.state = "done"; }
    else { r.stage += 1; r.stageAt = now; r.used = {}; r.held = 0; r.beatAt = 0; }
  } else return { party: p, changed: false };
  return { party: p, changed: true };
}
