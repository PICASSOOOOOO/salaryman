/**
 * The tower's ambience (user, Dec 17: "we need sound fx; the world is quiet; everything makes noise: workers, air con").
 * Synthesised with Web Audio, zero files. Continuous beds whose levels follow what is around you (set every quarter
 * second by the widget), plus one-shots for the life of the place. Everything is quiet on purpose: it sits under the
 * radio and the footsteps, never over them.
 */
import { mix, simAudio } from "./sfx";

export type AmbienceLevels = {
  /** The building's air handling: always on indoors, rattlier when the building is neglected. */
  hvac: number;
  /** How busy it is around you: the murmur of people nearby (0 empty, 1 crowded). */
  crowd: number;
  /** Machines close by (vending, cash machines, coolers, TVs): an electric hum. */
  machine: number;
  /** Fire barrels close by: crackle. */
  fire: number;
  /** Trucks idling at the dock. */
  engine: number;
  /** How worn the building is (0 cared for, 1 neglected): a rattle in the vents, a buzz in failing lights. */
  wear: number;
};

type Bed = { gain: GainNode; level: number };
let beds: Record<keyof AmbienceLevels, Bed> | null = null;
let out: GainNode | null = null;

function loopNoise(c: AudioContext, color: "white" | "brown"): AudioBufferSourceNode {
  const len = c.sampleRate * 3;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (color === "brown") { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
  }
  const s = c.createBufferSource();
  s.buffer = buf; s.loop = true;
  return s;
}

function build(c: AudioContext) {
  out = c.createGain();
  out.gain.value = 0.8;
  out.connect(c.destination);
  const bed = (): Bed => { const g = c.createGain(); g.gain.value = 0; g.connect(out!); return { gain: g, level: 0 }; };
  const b = { hvac: bed(), crowd: bed(), machine: bed(), fire: bed(), engine: bed(), wear: bed() };
  // air handling: low brown noise through a lowpass, a faint 60 Hz mains hum under it
  { const n = loopNoise(c, "brown"); const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 380; n.connect(f).connect(b.hvac.gain); n.start();
    const o = c.createOscillator(); o.frequency.value = 60; const g = c.createGain(); g.gain.value = 0.12; o.connect(g).connect(b.hvac.gain); o.start(); }
  // crowd: white noise in the voice band, gently wobbling, so it reads as many people talking at once far off
  { const n = loopNoise(c, "white"); const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 520; f.Q.value = 1.4;
    const wob = c.createOscillator(); wob.frequency.value = 0.7; const wg = c.createGain(); wg.gain.value = 140; wob.connect(wg).connect(f.frequency); wob.start();
    const g = c.createGain(); g.gain.value = 0.5; n.connect(f).connect(g).connect(b.crowd.gain); n.start(); }
  // machine hum: 120 Hz with a little sawtooth edge
  { const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = 120; const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 300;
    const g = c.createGain(); g.gain.value = 0.25; o.connect(f).connect(g).connect(b.machine.gain); o.start(); }
  // fire: crackly highpassed noise, chopped by a fast random-ish tremolo
  { const n = loopNoise(c, "white"); const f = c.createBiquadFilter(); f.type = "highpass"; f.frequency.value = 1500;
    const trem = c.createGain(); trem.gain.value = 0.3; const lfo = c.createOscillator(); lfo.type = "square"; lfo.frequency.value = 13; const lg = c.createGain(); lg.gain.value = 0.3; lfo.connect(lg).connect(trem.gain); lfo.start();
    n.connect(f).connect(trem).connect(b.fire.gain); n.start(); }
  // engines: a low diesel thrum
  { const o = c.createOscillator(); o.type = "sawtooth"; o.frequency.value = 38; const f = c.createBiquadFilter(); f.type = "lowpass"; f.frequency.value = 160;
    const lfo = c.createOscillator(); lfo.frequency.value = 6; const lg = c.createGain(); lg.gain.value = 3; lfo.connect(lg).connect(o.frequency); lfo.start();
    o.connect(f).connect(b.engine.gain); o.start(); }
  // wear: a rattle in the ducts and a fluorescent buzz
  { const n = loopNoise(c, "white"); const f = c.createBiquadFilter(); f.type = "bandpass"; f.frequency.value = 180; f.Q.value = 6;
    const lfo = c.createOscillator(); lfo.frequency.value = 9; const tg = c.createGain(); tg.gain.value = 0.5; const lg = c.createGain(); lg.gain.value = 0.5; lfo.connect(lg).connect(tg.gain); lfo.start();
    n.connect(f).connect(tg).connect(b.wear.gain); n.start();
    const o = c.createOscillator(); o.type = "square"; o.frequency.value = 240; const g = c.createGain(); g.gain.value = 0.03; o.connect(g).connect(b.wear.gain); o.start(); }
  beds = b;
}

/** Peak loudness of each bed (they all stay under the radio). */
// mixed gently (user, Dec 17): a soft bed under the radio, nothing that pokes out
const MAX: Record<keyof AmbienceLevels, number> = { hvac: 0.035, crowd: 0.045, machine: 0.018, fire: 0.035, engine: 0.05, wear: 0.018 };

export const ambience = {
  /** Set how loud each bed should be; they glide there so nothing pops. */
  update(levels: Partial<AmbienceLevels>) {
    const c = simAudio();
    if (!c) return;
    if (!beds) build(c);
    for (const [k, v] of Object.entries(levels) as Array<[keyof AmbienceLevels, number]>) {
      const bed = beds![k];
      const want = Math.max(0, Math.min(1, v)) * MAX[k] * mix.ambience;
      if (Math.abs(want - bed.level) < 0.0005) continue;
      bed.level = want;
      bed.gain.gain.setTargetAtTime(want, c.currentTime, 1.2); // slow glides, no jumps
    }
  },
  /** Fade everything out (muted, menus, leaving the sim). */
  silence() { const c = simAudio(); if (!c || !beds) return; for (const b of Object.values(beds)) { b.level = 0; b.gain.gain.setTargetAtTime(0, c.currentTime, 0.2); } },
  /** One-shots for the life of the tower; vol 0 to 1 by distance. */
  oneShot(kind: "register" | "typing" | "phone" | "ding" | "cough" | "beep" | "cooler" | "hum", vol = 1) {
    const c = simAudio();
    if (!c || vol <= 0.02) return;
    vol *= 0.55; // one-shots sit back in the mix
    if (!beds) build(c);
    const t0 = c.currentTime;
    const tone = (f: number, d: number, type: OscillatorType, v: number, at = 0, to?: number) => {
      const o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(f, t0 + at); if (to) o.frequency.exponentialRampToValueAtTime(to, t0 + at + d);
      g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, v * vol * mix.effects), t0 + at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + d);
      o.connect(g).connect(out!); o.start(t0 + at); o.stop(t0 + at + d + 0.03);
    };
    const tick = (at: number, f: number, v: number) => {
      const len = Math.floor(c.sampleRate * 0.02); const buf = c.createBuffer(1, len, c.sampleRate); const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const s = c.createBufferSource(); s.buffer = buf; const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = f; const g = c.createGain(); g.gain.value = v * vol * mix.effects;
      s.connect(bp).connect(g).connect(out!); s.start(t0 + at);
    };
    switch (kind) {
      case "register": tick(0, 2500, 0.12); tone(1568, 0.08, "square", 0.025, 0.05); tone(2093, 0.25, "triangle", 0.03, 0.12); break; // drawer clunk and the bell
      case "typing": for (let i = 0; i < 6 + Math.floor(Math.random() * 6); i++) tick(i * (0.08 + Math.random() * 0.07), 3200 + Math.random() * 900, 0.05); break;
      case "phone": for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) tone(i % 2 ? 1300 : 1600, 0.05, "square", 0.012, r * 1.2 + i * 0.05); break; // an 80s desk phone, two rings
      case "ding": tone(1319, 0.6, "sine", 0.03); tone(1047, 0.9, "sine", 0.03, 0.25); break; // an elevator car arriving
      case "cough": { tick(0, 500, 0.08); tick(0.12, 420, 0.06); break; }
      case "beep": for (let i = 0; i < 3; i++) tone(1150, 0.18, "square", 0.02, i * 0.5); break; // a truck backing up
      case "hum": { const base = 196 + Math.floor(Math.random() * 4) * 22; [0, 4, 7, 4].forEach((st, i) => tone(base * Math.pow(2, st / 12), 0.35, "sine", 0.018, i * 0.3)); break; } // someone humming along
      case "cooler": tone(180, 0.35, "sine", 0.02, 0, 90); tick(0.05, 900, 0.04); tick(0.2, 700, 0.03); break; // a glug
    }
  },
};
