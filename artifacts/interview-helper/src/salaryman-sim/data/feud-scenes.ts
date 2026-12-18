// Feuds you can see (user, Dec 19: NPCs against NPCs). When two people who are enemies, or one who holds a grudge
// against the other, end up standing near each other, it gets heated: they square up and trade words in bubbles.
// If one of the victim's crew, family or friends is close by, they step in and break it up (people look out for each
// other). At most once per pair an hour. Pure selection; the widget does the speaking.
import { ROSTER } from "./roster";
import { tieBetween } from "./social";

type Body = { id: string; kind: string; x: number; y: number; pose?: string; dead?: boolean; npcPath?: unknown[]; hostileTo?: string; fightTicks?: number };

export const SCENE_GAP_MS = 60 * 60_000;
const rid = (id: string) => (id.startsWith("life:") ? id.slice(5) : id);
const unitOf = new Map(ROSTER.map((n) => [n.id, n.unitId]));
const pick = (pool: string[], seed: string) => { let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) | 0; return pool[Math.abs(h) % pool.length]; };

const OPEN_ENEMY = ["You've got some nerve showing your face.", "Walk the other way.", "Still here? Shame.", "Don't look at me like that."];
const OPEN_GRUDGE = ["You think I forgot?", "You owe me. Don't pretend.", "I know what you did.", "You and me aren't done."];
const REPLY = ["Back off.", "Say that again.", "Not here. Not now.", "You want to do this? Here?", "Keep walking."];
const STEP_IN = ["Hey! Break it up.", "Not in here. Both of you.", "Leave it. Walk away.", "Enough. Security's right there."];

/** Now and then words aren't enough (user, Dec 19: feud incidents played out on the floor): a shove, a swing, or a
 * swing that puts someone down. Rare and the same for everyone (from the pair and the hour); a lookout nearby makes
 * it less likely to go that far. */
export type Escalation = "shove" | "swing" | "down";
export const escalationFor = (slot: string, lookout: boolean): Escalation | undefined => {
  let h = 0; for (const c of `${slot}:x`) h = (h * 31 + c.charCodeAt(0)) | 0;
  const r = (Math.abs(h) % 1000) / 1000;
  const scale = lookout ? 0.5 : 1;
  if (r < 0.04 * scale) return "down";
  if (r < 0.12 * scale) return "swing";
  if (r < 0.25 * scale) return "shove";
  return undefined;
};
export type Scene = { a: Body; b: Body; first: string; second: string; lookout?: { body: Body; line: string }; escalate?: Escalation };

/** Enemies or grudge holders close enough to start something, with their lines and anyone who steps in. */
export function feudScenes(bodies: Iterable<Body>, now: number, last: Map<string, number>, grudges: ReadonlyMap<string, ReadonlyMap<string, number>>): Scene[] {
  const all = [...bodies].filter((e) => e.kind === "npc" && e.id.startsWith("life:") && !e.dead && !e.hostileTo && !(e.fightTicks ?? 0));
  const idle = all.filter((e) => !e.npcPath?.length && e.pose !== "sit" && e.pose !== "sleep");
  const out: Scene[] = [];
  const busy = new Set<string>();
  for (let i = 0; i < idle.length; i++) for (let j = 0; j < idle.length; j++) {
    if (i === j) continue;
    const a = idle[i], b = idle[j];
    if (busy.has(a.id) || busy.has(b.id)) continue;
    if (Math.abs(a.x - b.x) > 3 || Math.abs(a.y - b.y) > 3) continue;
    const grudge = grudges.get(rid(a.id))?.has(rid(b.id)) ?? false;
    if (!grudge && (tieBetween(rid(a.id), rid(b.id)) !== "enemy" || a.id > b.id)) continue;
    const k = `${a.id}>${b.id}`;
    if ((last.get(k) ?? -Infinity) > now - SCENE_GAP_MS) continue;
    last.set(k, now); busy.add(a.id); busy.add(b.id);
    const slot = `${k}:${Math.floor(now / SCENE_GAP_MS)}`;
    // someone who looks out for the one being picked on
    const vu = unitOf.get(rid(b.id));
    const look = all.find((e) => e.id !== a.id && e.id !== b.id && Math.abs(e.x - b.x) <= 8 && Math.abs(e.y - b.y) <= 8
      && (unitOf.get(rid(e.id)) === vu || ["friend", "family"].includes(tieBetween(rid(e.id), rid(b.id)) ?? "")));
    const escalate = escalationFor(slot, !!look);
    out.push({ a, b, first: pick(grudge ? OPEN_GRUDGE : OPEN_ENEMY, slot), second: pick(REPLY, `${slot}:r`), ...(look ? { lookout: { body: look, line: pick(STEP_IN, `${slot}:l`) } } : {}), ...(escalate ? { escalate } : {}) });
  }
  return out;
}
