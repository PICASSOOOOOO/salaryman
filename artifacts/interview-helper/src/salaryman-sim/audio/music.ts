/**
 * SALARYMAN music, played live with the 1999 analog synth (the same engine the 1999 studio uses).
 * A slow generative score: warm pad chords, a sub bass and sparse plucks, in a key chosen by the floor.
 * Nothing is downloaded and nothing repeats exactly.
 */
import { vaEngine } from "../../pages/1999/engines/va";
import type { EngineRuntime } from "../../pages/1999/engines/types";
import { kit808Engine } from "../../pages/1999/engines/drums";
import { mix, roomIn, simAudio } from "./sfx";
import { STYLES, type Style } from "../data/stations";

const MINOR = [0, 2, 3, 5, 7, 8, 10];
// what plays: a station's style, or an album (a style and a fixed seed, so it sounds the same every time)
let style: Style = STYLES.ambient;
let seed: number | null = null;
let quality = 1;
let rngState = 1;
const rand = () => {
  if (seed === null) return Math.random();
  rngState = (Math.imul(rngState, 1664525) + 1013904223) >>> 0;
  return rngState / 4294967296;
};
const beat = () => 60 / style.bpm;

type Voices = { pad: EngineRuntime; bass: EngineRuntime; pluck: EngineRuntime; drums: EngineRuntime | null };

let voices: Voices | null = null;
let bus: GainNode | null = null;
let timer: number | undefined;
let nextBar = 0;
let barIndex = 0;
let keyRoot = 45; // A2
let starting = false;
let muffle: BiquadFilterNode | null = null;
let on = false;

const preset = (id: string) => vaEngine.presets.find((p) => p.id === id)!;

async function build(ctx: AudioContext): Promise<Voices> {
  bus = ctx.createGain();
  bus.gain.value = 0;
  // through a wall the music loses its highs (muffled); in the same room the filter opens all the way
  muffle = ctx.createBiquadFilter();
  muffle.type = "lowpass";
  muffle.frequency.value = 18000;
  bus.connect(muffle);
  muffle.connect(ctx.destination);
  { const g = ctx.createGain(); g.gain.value = 0.5; muffle.connect(g).connect(roomIn(ctx)); }
  const make = (id: string) => vaEngine.create({ context: ctx, output: bus!, patch: { presetId: id, params: preset(id).params } });
  const drums = style.drums ? await kit808Engine.create({ context: ctx, output: bus!, patch: { presetId: kit808Engine.presets[1].id, params: kit808Engine.presets[1].params } }) : null;
  return { pad: await make(style.pad), bass: await make(style.bass), pluck: await make(style.lead), drums };
}

function scheduleBar(ctx: AudioContext, at: number) {
  if (!voices) return;
  const BEAT = beat();
  const root = keyRoot + style.progression[barIndex % style.progression.length];
  const sw = (i: number, unit: number) => at + i * unit + (i % 2 === 1 ? style.swing * unit : 0);
  // pad: the chord held for the bar
  for (const interval of style.chord) voices.pad.trigger({ note: root + 12 + interval, velocity: 48, time: at, duration: BEAT * 3.9 });
  // bass on its steps (eighths)
  for (const st of style.bassSteps) voices.bass.trigger({ note: root + (st % 4 === 2 && style.bassSteps.length <= 4 ? 7 : 0), velocity: st === 0 ? 72 : 58, time: sw(st, BEAT / 2), duration: BEAT * 0.45 });
  // lead: an arpeggio up the chord, or sparse notes from the scale
  for (let s16 = 0; s16 < (style.arp ? 16 : 8); s16++) {
    const unit = style.arp ? BEAT / 4 : BEAT / 2;
    if (!style.arp && rand() > style.leadRate) continue;
    const note = style.arp
      ? root + 24 + style.chord[s16 % style.chord.length]
      : root + 24 + style.scale[Math.floor(rand() * style.scale.length)] + (rand() > 0.6 ? 12 : 0);
    voices.pluck.trigger({ note, velocity: 34 + Math.floor(rand() * 22), time: sw(s16, unit), duration: unit * 0.8 });
  }
  // drums (808): kick 36, snare 38, hat 42, in sixteenths
  if (voices.drums && style.drums) {
    const d = style.drums, u = BEAT / 4;
    for (const k of d.kick) voices.drums.trigger({ note: 36, velocity: 100, time: sw(k, u), duration: u });
    for (const k of d.snare) voices.drums.trigger({ note: 38, velocity: 80, time: sw(k, u), duration: u });
    for (const k of d.hat) voices.drums.trigger({ note: 42, velocity: 40 + Math.floor(rand() * 20), time: sw(k, u), duration: u });
  }
  void ctx;
  barIndex += 1;
}

function tick() {
  const ctx = simAudio();
  if (!ctx || !voices) return;
  if (nextBar < ctx.currentTime) nextBar = ctx.currentTime + 0.1;
  while (nextBar < ctx.currentTime + 1.5) {
    scheduleBar(ctx, nextBar);
    nextBar += beat() * 4;
  }
}

export const music = {
  /** True once the score is playing. */
  get playing() { return on; },
  /** Start the score (needs the audio context unlocked by a tap or key). */
  async start() {
    if (on || starting) return;
    const ctx = simAudio();
    if (!ctx) return;
    starting = true;
    try {
      voices = await build(ctx);
      on = true;
      nextBar = ctx.currentTime + 0.2;
      timer = window.setInterval(tick, 400);
      tick();
    } finally {
      starting = false;
    }
  },
  /** 0 (clear, same room) to 1 (heavy wall between): how muffled the radio sounds. */
  setMuffle(amount: number) {
    const ctx = simAudio();
    // a cheap set loses its highs as well: the device's quality caps the filter
    if (muffle && ctx) muffle.frequency.setTargetAtTime((800 + 17200 * quality) * Math.pow(1 - Math.max(0, Math.min(1, amount)), 2) + 350, ctx.currentTime, 0.4);
  },
  /** 0 to 1, how loud the radio is for the listener right now. */
  setLevel(level: number) {
    const ctx = simAudio();
    if (bus && ctx) bus.gain.setTargetAtTime(0.32 * mix.music * Math.max(0, Math.min(1, level)), ctx.currentTime, 0.25);
  },
  stop() {
    on = false;
    if (timer) window.clearInterval(timer);
    timer = undefined;
    if (voices) { voices.pad.dispose(); voices.bass.dispose(); voices.pluck.dispose(); voices.drums?.dispose(); voices = null; }
    bus?.disconnect();
    bus = null;
  },
  /**
   * What to play (user, Dec 18: stations you can change, tapes and CDs you own). A new style rebuilds the instruments;
   * an album keeps its own key and seed, so it plays back the same way each time.
   */
  async play(next: Style, album?: { seed: number; key: number }) {
    const changed = next.id !== style.id || (album?.seed ?? null) !== seed;
    style = next;
    seed = album ? album.seed : null;
    rngState = (album?.seed ?? 1) * 7919;
    if (album) keyRoot = album.key;
    barIndex = 0;
    if (changed && on) { music.stop(); await music.start(); }
  },
  /** 0 to 1, how clean the device sounds (a pocket radio 0.3, a stereo 1). */
  setQuality(q: number) { quality = Math.max(0.1, Math.min(1, q)); },
  /** Each floor gets its own key; the lobby sits in A minor. */
  setFloor(floorId: string) {
    if (seed !== null) return; // an album keeps its own key
    const n = floorId === "01" ? 0 : Number(floorId) || 0;
    keyRoot = 45 + [0, 0, 5, 7, 2, 10, 3, 8][n % 8];
  },
};
export { MINOR };
