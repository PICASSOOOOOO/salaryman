/**
 * Scooter engines, synthesised (no files): the electric whines up and down with speed, the gas two-stroke kicks over,
 * idles in a buzzy putter and climbs into its ring-ding rasp as you ride (user, Dec 18: "make sure you have the sounds
 * for both"). Follows the mixer's MASTER and EFFECTS levels.
 */
import { mix, simAudio } from "./sfx";
import type { Engine } from "../data/vehicles";

type Running = { kind: Engine; out: GainNode; osc: OscillatorNode[]; filt?: BiquadFilterNode; noiseG?: GainNode; stop: () => void };

function noiseSource(c: AudioContext) {
  const b = c.createBuffer(1, c.sampleRate, c.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  const s = c.createBufferSource(); s.buffer = b; s.loop = true; return s;
}

function makeEngine() {
let cur: Running | null = null;
let speed = 0;
let vol = 1;
const level = () => mix.master * mix.effects * vol;
function engineStart(kind: Engine) {
  engineStop();
  const c = simAudio();
  if (!c) return;
  const t = c.currentTime;
  const out = c.createGain(); out.gain.value = 0; out.connect(c.destination);
  if (kind === "electric") {
    // a motor whine (two close sines) and a faint gear hiss; a rising chirp as it wakes
    const a = c.createOscillator(); a.type = "sine"; a.frequency.value = 160;
    const b = c.createOscillator(); b.type = "triangle"; b.frequency.value = 323;
    const bg = c.createGain(); bg.gain.value = 0.35; b.connect(bg).connect(out); a.connect(out);
    const n = noiseSource(c); const hp = c.createBiquadFilter(); hp.type = "highpass"; hp.frequency.value = 3000;
    const ng = c.createGain(); ng.gain.value = 0.02; n.connect(hp).connect(ng).connect(out);
    a.start(); b.start(); n.start();
    a.frequency.setValueAtTime(90, t); a.frequency.exponentialRampToValueAtTime(160, t + 0.4);
    out.gain.setTargetAtTime(0.05 * level(), t, 0.1);
    cur = { kind, out, osc: [a, b], noiseG: ng, stop: () => { a.stop(); b.stop(); n.stop(); } };
  } else {
    // two-stroke: a sawtooth pulse train (one pulse per firing) through a resonant low-pass, a sub-octave square for
    // body, and exhaust rasp from band-passed noise; kicked over with three sputters before it catches
    const a = c.createOscillator(); a.type = "sawtooth"; a.frequency.value = 34;
    const sub = c.createOscillator(); sub.type = "square"; sub.frequency.value = 17;
    const sg = c.createGain(); sg.gain.value = 0.4;
    const lp = c.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 700; lp.Q.value = 6;
    const shape = c.createWaveShaper(); const k = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = i / 128 - 1; k[i] = Math.tanh(x * 2.5); }
    shape.curve = k;
    a.connect(shape); sub.connect(sg).connect(shape); shape.connect(lp).connect(out);
    const n = noiseSource(c); const bp = c.createBiquadFilter(); bp.type = "bandpass"; bp.frequency.value = 1400; bp.Q.value = 1.2;
    const ng = c.createGain(); ng.gain.value = 0.05; n.connect(bp).connect(ng).connect(out);
    // a slow wobble in the idle, as an air-cooled single does
    const wob = c.createOscillator(); wob.frequency.value = 3.2; const wg = c.createGain(); wg.gain.value = 2.5; wob.connect(wg).connect(a.frequency);
    a.start(); sub.start(); n.start(); wob.start();
    out.gain.setValueAtTime(0, t);
    for (let i = 0; i < 3; i++) { out.gain.setValueAtTime(0.16 * level(), t + i * 0.22); out.gain.setTargetAtTime(0.01, t + i * 0.22 + 0.05, 0.03); }
    out.gain.setTargetAtTime(0.1 * level(), t + 0.75, 0.08);
    cur = { kind, out, osc: [a, sub], filt: lp, noiseG: ng, stop: () => { a.stop(); sub.stop(); n.stop(); wob.stop(); } };
  }
  engineSpeed(0);
}

/** 0 at idle, 1 flat out: pitch, brightness and loudness follow. */
function engineSpeed(v: number) {
  speed += (Math.max(0, Math.min(1, v)) - speed) * 0.5;
  const c = simAudio();
  if (!c || !cur) return;
  const t = c.currentTime;
  if (cur.kind === "electric") {
    cur.osc[0].frequency.setTargetAtTime(160 + speed * 520, t, 0.25);
    cur.osc[1].frequency.setTargetAtTime(323 + speed * 1050, t, 0.25);
    cur.out.gain.setTargetAtTime((0.04 + speed * 0.06) * level(), t, 0.2);
  } else {
    cur.osc[0].frequency.setTargetAtTime(34 + speed * 86, t, 0.3);
    cur.osc[1].frequency.setTargetAtTime(17 + speed * 43, t, 0.3);
    cur.filt?.frequency.setTargetAtTime(700 + speed * 1900, t, 0.3);
    cur.noiseG?.gain.setTargetAtTime(0.05 + speed * 0.1, t, 0.3);
    cur.out.gain.setTargetAtTime((0.1 + speed * 0.07) * level(), t, 0.2);
  }
}

function engineStop() {
  const r = cur; cur = null; speed = 0;
  const c = simAudio();
  if (!r) return;
  if (!c) { try { r.stop(); } catch { /* ignore */ } return; }
  r.out.gain.setTargetAtTime(0, c.currentTime, r.kind === "gas" ? 0.15 : 0.08);
  window.setTimeout(() => { try { r.stop(); r.out.disconnect(); } catch { /* ignore */ } }, 900);
}
return {
  start: engineStart,
  speed: engineSpeed,
  stop: engineStop,
  /** Distance fade for someone else's scooter (1 = your own). */
  volume(v: number) { vol = Math.max(0, Math.min(1, v)); engineSpeed(speed); },
  get kind() { return cur?.kind ?? null; },
};
}

const own = makeEngine();
export const engineStart = own.start;
export const engineSpeed = own.speed;
export const engineStop = own.stop;
/** Another player's scooter nearby: one voice, for the nearest rider. */
export const otherEngine = makeEngine();
