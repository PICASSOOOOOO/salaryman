/**
 * SALARYMAN music, played live with the 1999 analog synth (the same engine the 1999 studio uses).
 * A slow generative score: warm pad chords, a sub bass and sparse plucks, in a key chosen by the floor.
 * Nothing is downloaded and nothing repeats exactly.
 */
import { vaEngine } from "../../pages/1999/engines/va";
import type { EngineRuntime } from "../../pages/1999/engines/types";
import { mix, simAudio } from "./sfx";

const MINOR = [0, 2, 3, 5, 7, 8, 10];
const PENTA = [0, 3, 5, 7, 10];
// i - VI - III - VII, as scale-degree roots in semitones above the key
const PROGRESSION = [0, 8, 3, 10];
const BPM = 66;
const BEAT = 60 / BPM;

type Voices = { pad: EngineRuntime; bass: EngineRuntime; pluck: EngineRuntime };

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
  const make = (id: string) => vaEngine.create({ context: ctx, output: bus!, patch: { presetId: id, params: preset(id).params } });
  return { pad: await make("warm-pad"), bass: await make("sub-bass"), pluck: await make("pluck") };
}

function scheduleBar(ctx: AudioContext, at: number) {
  if (!voices) return;
  const rootSemi = PROGRESSION[barIndex % PROGRESSION.length];
  const root = keyRoot + rootSemi;
  // pad: a minor-ish triad held for the whole bar
  for (const interval of [0, 3, 7, 12]) voices.pad.trigger({ note: root + 12 + interval, velocity: 52, time: at, duration: BEAT * 3.9 });
  // bass: root on the one, fifth on the three
  voices.bass.trigger({ note: root, velocity: 70, time: at, duration: BEAT * 1.6 });
  voices.bass.trigger({ note: root + 7, velocity: 56, time: at + BEAT * 2, duration: BEAT * 1.4 });
  // sparse plucks from the pentatonic scale
  for (let eighth = 0; eighth < 8; eighth++) {
    if (Math.random() > 0.34) continue;
    const degree = PENTA[Math.floor(Math.random() * PENTA.length)] + (Math.random() > 0.6 ? 12 : 0);
    voices.pluck.trigger({ note: root + 24 + degree, velocity: 38 + Math.floor(Math.random() * 22), time: at + eighth * (BEAT / 2), duration: BEAT * 0.4 });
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
    nextBar += BEAT * 4;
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
    if (muffle && ctx) muffle.frequency.setTargetAtTime(18000 * Math.pow(1 - Math.max(0, Math.min(1, amount)), 2) + 350, ctx.currentTime, 0.4);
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
    if (voices) { voices.pad.dispose(); voices.bass.dispose(); voices.pluck.dispose(); voices = null; }
    bus?.disconnect();
    bus = null;
  },
  /** Each floor gets its own key; the lobby sits in A minor. */
  setFloor(floorId: string) {
    const n = floorId === "01" ? 0 : Number(floorId) || 0;
    keyRoot = 45 + [0, 0, 5, 7, 2, 10, 3, 8][n % 8];
  },
};
export { MINOR };
