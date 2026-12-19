/** Speaks a line in an ElevenLabs voice through the app's /api/tts; returns false if it can't, so the murmur takes over. */
import { mix } from "./sfx";
const cache = new Map<string, string>();
let current: HTMLAudioElement | null = null;
export function stopVoiced() { if (current) { current.pause(); current = null; } }
export async function speakVoiced(text: string, voiceId: string, muted: boolean): Promise<boolean> {
  if (muted || !text.trim()) return false;
  const key = `${voiceId}|${text}`;
  try {
    let url = cache.get(key);
    if (!url) {
      const r = await fetch("/api/tts", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: text.slice(0, 280), voiceId }) });
      if (!r.ok || !(r.headers.get("X-TTS-Provider") === "elevenlabs")) return false;
      url = URL.createObjectURL(await r.blob());
      if (cache.size > 60) { const [k, v] = cache.entries().next().value as [string, string]; URL.revokeObjectURL(v); cache.delete(k); }
      cache.set(key, url);
    }
    stopVoiced();
    const a = new Audio(url); a.volume = Math.min(1, mix.master * mix.voices); current = a;
    await a.play();
    return true;
  } catch { return false; }
}
