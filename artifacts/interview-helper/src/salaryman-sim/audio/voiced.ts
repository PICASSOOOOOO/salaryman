/** Speaks a line in an ElevenLabs voice through the app's /api/tts. Returns -1 if it can't (the murmur takes over),
 *  else the characters newly generated (0 for a cached replay), which the sim bills (VOICE_FIAT_PER_CHAR). */
import { mix } from "./sfx";
const cache = new Map<string, string>();
let current: HTMLAudioElement | null = null;
export function stopVoiced() { if (current) { current.pause(); current = null; } }
export async function speakVoiced(text: string, voiceId: string, muted: boolean): Promise<number> {
  if (muted || !text.trim()) return -1;
  let fresh = 0;
  const key = `${voiceId}|${text}`;
  try {
    let url = cache.get(key);
    if (!url) {
      const r = await fetch("/api/tts", { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: text.slice(0, 280), voiceId }) });
      if (!r.ok || !(r.headers.get("X-TTS-Provider") === "elevenlabs")) return -1;
      fresh = Math.min(280, text.length);
      url = URL.createObjectURL(await r.blob());
      if (cache.size > 60) { const [k, v] = cache.entries().next().value as [string, string]; URL.revokeObjectURL(v); cache.delete(k); }
      cache.set(key, url);
    }
    stopVoiced();
    const a = new Audio(url); a.volume = Math.min(1, mix.master * mix.voices); current = a;
    await a.play();
    return fresh;
  } catch { return -1; }
}

