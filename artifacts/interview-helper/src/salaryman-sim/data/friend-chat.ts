// Friends who meet (AUTOPILOT 5): two friends standing idle within 2 tiles of each other turn to face each other and
// trade two short lines, at most once per pair an hour. Pure data and selection; the widget does the speaking.
import { tieBetween } from "./social";

type Body = { id: string; kind: string; x: number; y: number; pose?: string; dead?: boolean; npcPath?: unknown[]; hostileTo?: string; fightTicks?: number };

const OPEN: Record<string, string[]> = {
  morning: ["Morning. Coffee yet?", "You look half awake.", "Early one, huh?"],
  afternoon: ["Long day?", "Still standing, I see.", "Lunch was terrible."],
  evening: ["Almost done?", "Heading home soon?", "What a shift."],
  night: ["Can't sleep either?", "Quiet tonight.", "You're still here?"],
};
const REPLY = ["Ha. Don't ask.", "Same as always.", "Barely.", "You know how it is.", "Tell me about it.", "Getting there."];

export const FRIEND_GAP_MS = 60 * 60_000;
const rid = (id: string) => (id.startsWith("life:") ? id.slice(5) : id);
const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
const pick = (pool: string[], seed: string) => { let h = 0; for (const c of seed) h = (h * 31 + c.charCodeAt(0)) | 0; return pool[Math.abs(h) % pool.length]; };
export const partOfDay = (h: number) => (h >= 5 && h < 12 ? "morning" : h < 17 ? "afternoon" : h < 22 ? "evening" : "night");

/** Friend pairs ready to chat now, with their two lines. Marks them in `last`. */
export function friendChats(bodies: Iterable<Body>, now: number, last: Map<string, number>, hour: number) {
  const idle = [...bodies].filter((e) => e.kind === "npc" && e.id.startsWith("life:") && !e.dead && !e.npcPath?.length && e.pose === "stand" && !e.hostileTo && !(e.fightTicks ?? 0));
  const out: { a: Body; b: Body; first: string; second: string }[] = [];
  const busy = new Set<string>();
  for (let i = 0; i < idle.length; i++) for (let j = i + 1; j < idle.length; j++) {
    const a = idle[i], b = idle[j];
    if (busy.has(a.id) || busy.has(b.id)) continue;
    if (Math.abs(a.x - b.x) > 2 || Math.abs(a.y - b.y) > 2) continue;
    if (tieBetween(rid(a.id), rid(b.id)) !== "friend") continue;
    const k = pairKey(a.id, b.id);
    if ((last.get(k) ?? -Infinity) > now - FRIEND_GAP_MS) continue;
    last.set(k, now); busy.add(a.id); busy.add(b.id);
    const slot = `${k}:${Math.floor(now / FRIEND_GAP_MS)}`;
    out.push({ a, b, first: pick(OPEN[partOfDay(hour)], slot), second: pick(REPLY, `${slot}:r`) });
  }
  return out;
}
