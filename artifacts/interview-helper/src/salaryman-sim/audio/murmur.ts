/**
 * NPC and player speech as murmurs, ported from the SALARYMAN murmur lab (Animal Crossing / Sims style gibberish).
 * Each letter becomes a short vowel-shaped syllable: pitch, speed, timbre and mood make a voice.
 * Generated live, zero asset cost.
 */
import { mix, roomIn, simAudio } from "./sfx";

export type Mood = "neutral" | "happy" | "stressed" | "tired" | "angry";
export type Voice = { pitch: number; speed: number; wave: OscillatorType; mood: Mood };

const MOODS: Record<Mood, { semi: number; rate: number; jit: number; slope: number; gap: number; amp: number }> = {
  neutral: { semi: 0, rate: 1, jit: 1.5, slope: 0, gap: 1, amp: 0.8 },
  happy: { semi: 3, rate: 1.15, jit: 3, slope: 0.25, gap: 0.85, amp: 0.9 },
  stressed: { semi: 2, rate: 1.4, jit: 4, slope: 0, gap: 0.6, amp: 0.85 },
  tired: { semi: -3, rate: 0.75, jit: 1, slope: -0.2, gap: 1.5, amp: 0.6 },
  angry: { semi: -1, rate: 1.2, jit: 2.5, slope: -0.1, gap: 0.8, amp: 1.15 },
};
const VOWEL: Record<string, [number, number]> = { a: [800, 1200], e: [400, 2000], i: [300, 2300], o: [450, 800], u: [330, 1000] };
const VK = "aeiou";
const WAVES: OscillatorType[] = ["triangle", "triangle", "square", "sine", "sawtooth"];

/** Lobby voices from the lab, then a stable voice for anyone else from their id. */
const KNOWN: Record<string, Voice> = {
  "portrait:Judge": { pitch: 82, speed: 0.72, wave: "sine", mood: "neutral" },
  "lobby-receptionist": { pitch: 290, speed: 1.2, wave: "triangle", mood: "happy" },
  "lobby-security-west": { pitch: 110, speed: 0.85, wave: "sawtooth", mood: "neutral" },
  "bank-guard-1": { pitch: 104, speed: 0.85, wave: "sawtooth", mood: "neutral" },
  "lobby-security-east": { pitch: 120, speed: 0.9, wave: "sawtooth", mood: "neutral" },
  "lobby-builder-1": { pitch: 150, speed: 0.95, wave: "triangle", mood: "tired" },
  "lobby-builder-2": { pitch: 175, speed: 1.1, wave: "square", mood: "neutral" },
  "lobby-engineer-1": { pitch: 340, speed: 1.5, wave: "sine", mood: "stressed" },
  "lobby-engineer-2": { pitch: 210, speed: 1.1, wave: "square", mood: "neutral" },
};
export function voiceFor(id: string): Voice {
  if (KNOWN[id]) return KNOWN[id];
  let h = 0;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { pitch: 100 + (h % 260), speed: 0.8 + ((h >> 4) % 80) / 100, wave: WAVES[(h >>> 8) % WAVES.length] ?? "triangle", mood: "neutral" };
}
/** The dialogue moods used in the sim, mapped onto murmur moods. */
export function moodFor(m: string | undefined): Mood | undefined {
  if (m === "happy") return "happy";
  if (m === "mad") return "angry";
  if (m === "nervous") return "stressed";
  if (m === "sad") return "tired";
  return m === "professional" || m === "surprised" ? "neutral" : undefined;
}

let noiseBuf: AudioBuffer | null = null;
let live: OscillatorNode[] = [];
let gain = 1;
/** 0 to 1: how loud the speaker is for the listener (proximity). */
export const setMurmurLevel = (g: number) => { gain = Math.max(0, Math.min(1, g)); };

function syllable(ctx: AudioContext, out: AudioNode, t: number, ch: string, v: Voice, m: (typeof MOODS)[Mood], semi: number, dur: number, mood: Mood) {
  const lower = ch.toLowerCase();
  const code = lower.charCodeAt(0);
  const vowel = VK.includes(lower) ? lower : VK[code % 5];
  const f = v.pitch * Math.pow(2, (m.semi + semi) / 12);
  const osc = ctx.createOscillator();
  osc.type = v.wave ?? "triangle";
  osc.frequency.setValueAtTime(f * 1.04, t);
  osc.frequency.exponentialRampToValueAtTime(f, t + dur * 0.4);
  const g = ctx.createGain();
  const shift = Math.min(1.35, Math.max(0.8, v.pitch / 180));
  VOWEL[vowel].forEach((fr, k) => {
    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = fr * shift;
    bp.Q.value = k ? 9 : 6;
    osc.connect(bp);
    bp.connect(g);
  });
  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = mood === "angry" ? 4200 : 2600;
  osc.connect(lp);
  lp.connect(g);
  const a = 0.22 * m.amp * gain * mix.voices;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(a, t + 0.008);
  g.gain.setTargetAtTime(a * 0.6, t + 0.02, dur * 0.3);
  g.gain.linearRampToValueAtTime(0, t + dur);
  g.connect(out);
  if (!VK.includes(lower) && code % 3 === 0) {
    noiseBuf ??= (() => {
      const b = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.05), ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      return b;
    })();
    const n = ctx.createBufferSource();
    n.buffer = noiseBuf;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 3500;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.06 * m.amp * gain, t);
    ng.gain.exponentialRampToValueAtTime(0.0001, t + 0.03);
    n.connect(hp);
    hp.connect(ng);
    ng.connect(out);
    n.start(t);
    n.stop(t + 0.04);
  }
  osc.start(t);
  osc.stop(t + dur + 0.02);
  live.push(osc);
  osc.onended = () => { live = live.filter((o) => o !== osc); };
}

/** Murmur a line. Returns how long it takes to say, in seconds. Silent when audio is locked or muted. */
export function murmur(text: string, voice: Voice, moodName?: Mood): number {
  const ctx = simAudio();
  if (!ctx) return 0;
  const mood = moodName ?? voice.mood;
  const m = MOODS[mood];
  const out = ctx.createGain();
  out.gain.value = 0.7;
  out.connect(ctx.destination);
  out.connect(roomIn(ctx));
  const chars = [...text];
  const step = 0.075 / (voice.speed * m.rate);
  const letters = chars.filter((c) => /[a-z0-9]/i.test(c)).length || 1;
  const q = /\?\s*$/.test(text);
  const ex = /!\s*$/.test(text);
  let t = ctx.currentTime + 0.05;
  let i = 0;
  for (const ch of chars) {
    if (/[a-z0-9]/i.test(ch)) {
      const prog = i / letters;
      let semi = m.slope * 12 * prog + (Math.random() * 2 - 1) * m.jit + ((ch.charCodeAt(0) % 7) - 3) * 0.5;
      if (q && prog > 0.75) semi += 6 * (prog - 0.75) * 4;
      if (ex) semi += 1.5;
      const d = step * (0.9 + Math.random() * 0.3);
      syllable(ctx, out, t, ch, voice, m, semi, d, mood);
      t += d;
      i++;
    } else if (ch === " ") t += step * 0.6 * m.gap;
    else if (/[.,!?…]/.test(ch)) t += step * 2.5 * m.gap;
  }
  return t - ctx.currentTime;
}
/** Cut off whatever is being said (the player moved on). */
export function hush() {
  for (const o of live) { try { o.stop(); } catch { /* already stopped */ } }
  live = [];
}
