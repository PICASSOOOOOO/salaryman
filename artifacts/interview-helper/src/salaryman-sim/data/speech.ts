// What people are saying right now (user, Dec 18: "proximity chat ... with transcripts above heads when talking or
// chatting"). A line shows as a bubble over the speaker's head for a few seconds; the 3D scene reads this each frame.
// Keys: "me" for the player, an entity id for NPCs, "remote-<id>" for other players.
export const SPEECH = new Map<string, { text: string; until: number }>();
export const SAY_RANGE = 14; // tiles: how far a spoken line carries
export function sayOver(id: string, text: string, ms?: number): void {
  const t = text.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 140);
  if (!t) return;
  SPEECH.set(id, { text: t, until: Date.now() + (ms ?? Math.min(9000, Math.max(3000, 2200 + t.length * 60))) });
}
export function speechFor(id: string, now = Date.now()): string | null {
  const s = SPEECH.get(id);
  if (!s) return null;
  if (s.until < now) { SPEECH.delete(id); return null; }
  return s.text;
}
const base = () => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? "/";
/** Says a line out loud on this floor: other players within range see it over your head. */
export async function sendSay(floor: string, text: string): Promise<boolean> {
  try {
    const r = await fetch(`${base()}api/sim/world/${floor.replace(/^floor-/, "")}/say`, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text }) });
    return r.ok;
  } catch { return false; }
}
