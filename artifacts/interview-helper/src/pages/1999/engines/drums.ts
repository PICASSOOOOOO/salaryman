import { getNoiseBuffer } from "./va";
import { resolveParams, type EngineDefinition, type EngineId, type EngineParamSpec, type EnginePreset, type EngineRuntime, type NoteTrigger } from "./types";

// Analog-style drum synthesis written for 1999. Each voice is built from
// oscillators, filtered noise and envelopes; no samples or ROM data.

export const KIT808_VOICES = ["BD", "SD", "LT", "MT", "HT", "RS", "CP", "CB", "CH", "OH", "CY", "CL"];
export const KIT909_VOICES = ["BD", "SD", "LT", "MT", "HT", "RS", "CP", "CH", "OH", "CR", "RD"];

/** Canonical General MIDI note per voice name (used for MIDI out and recording). */
const GM_NOTE: Record<string, number> = { BD: 36, RS: 37, SD: 38, CP: 39, LT: 41, CH: 42, MT: 45, OH: 46, HT: 48, CY: 49, CR: 49, RD: 51, CB: 56, CL: 75 };
/** Extra GM notes that fold onto a kit voice. */
const GM_ALIASES: Record<number, string> = { 35: "BD", 40: "SD", 43: "LT", 44: "CH", 47: "MT", 50: "HT", 52: "CY", 53: "RD", 55: "CY", 57: "CY", 59: "RD", 76: "CL" };

export function drumNoteForVoice(voices: string[], voiceIndex: number): number {
  return GM_NOTE[voices[voiceIndex]] ?? 36 + voiceIndex;
}

/**
 * Maps an incoming MIDI note to a kit voice: General MIDI drum notes first,
 * then the controller's pad mapping (pad index = voice index).
 */
export function drumVoiceForNote(voices: string[], note: number, padNotes: number[] = []): number {
  const direct = voices.findIndex(voice => GM_NOTE[voice] === note);
  if (direct >= 0) return direct;
  const alias = GM_ALIASES[note];
  if (alias) {
    const aliased = voices.indexOf(alias);
    if (aliased >= 0) return aliased;
    if (alias === "CY") return voices.indexOf("CR");
    if (alias === "RD" && voices.indexOf("RD") < 0) return voices.indexOf("CY");
  }
  const padIndex = padNotes.indexOf(note);
  return padIndex >= 0 && padIndex < voices.length ? padIndex : -1;
}

const kitParams = (voices: string[]): EngineParamSpec[] => [
  { id: "tune", label: "TUNE", min: -12, max: 12, step: 1, default: 0, group: "KIT" },
  { id: "decay", label: "DECAY %", min: 25, max: 200, step: 1, default: 100, group: "KIT" },
  { id: "tone", label: "TONE", min: 0, max: 100, step: 1, default: 50, group: "KIT" },
  { id: "snappy", label: "SNAPPY", min: 0, max: 100, step: 1, default: 50, group: "KIT" },
  { id: "drive", label: "DRIVE", min: 0, max: 100, step: 1, default: 0, group: "KIT" },
  { id: "level", label: "LEVEL", min: 0, max: 100, step: 1, default: 80, group: "KIT" },
  ...voices.map((voice, index) => ({ id: `lv${index}`, label: voice, min: 0, max: 100, step: 1, default: 80, group: "VOICES" })),
];

const KIT808_PARAMS = kitParams(KIT808_VOICES);
const KIT909_PARAMS = kitParams(KIT909_VOICES);

const METAL_FREQS = [205.3, 304.4, 369.6, 522.7, 540, 800];

type Ctx = BaseAudioContext;

function env(ctx: Ctx, time: number, peak: number, decaySec: number, attack = 0.001): GainNode {
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, time);
  gain.gain.linearRampToValueAtTime(Math.max(0.0001, peak), time + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, time + attack + Math.max(0.005, decaySec));
  return gain;
}

function osc(ctx: Ctx, type: OscillatorType, freq: number, time: number, stopAt: number): OscillatorNode {
  const node = ctx.createOscillator();
  node.type = type;
  node.frequency.setValueAtTime(freq, time);
  node.start(time);
  node.stop(stopAt);
  return node;
}

function noise(ctx: Ctx, time: number, stopAt: number): AudioBufferSourceNode {
  const node = ctx.createBufferSource();
  node.buffer = getNoiseBuffer(ctx);
  node.loop = true;
  node.start(time, Math.random() * 0.5);
  node.stop(stopAt);
  return node;
}

function filter(ctx: Ctx, type: BiquadFilterType, freq: number, q = 0.7): BiquadFilterNode {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = freq;
  node.Q.value = q;
  return node;
}

function metal(ctx: Ctx, time: number, stopAt: number, tuneRatio: number, out: AudioNode) {
  const sum = ctx.createGain();
  sum.gain.value = 0.18;
  METAL_FREQS.forEach(freq => osc(ctx, "square", freq * tuneRatio, time, stopAt).connect(sum));
  sum.connect(out);
}

type HitArgs = { ctx: Ctx; out: AudioNode; time: number; vel: number; p: Record<string, number>; tuneRatio: number; decay: number; voice: string };

function hit808({ ctx, out, time, vel, p, tuneRatio, decay, voice }: HitArgs): GainNode | null {
  const tone = p.tone / 100;
  switch (voice) {
    case "BD": {
      const length = 0.45 * decay + 0.1;
      const body = osc(ctx, "sine", 52 * tuneRatio, time, time + length + 0.05);
      body.frequency.setValueAtTime(52 * tuneRatio * (2.4 + tone * 1.6), time);
      body.frequency.exponentialRampToValueAtTime(52 * tuneRatio, time + 0.045);
      const amp = env(ctx, time, vel * 1.1, length);
      body.connect(amp).connect(out);
      const click = osc(ctx, "triangle", 1200, time, time + 0.01);
      click.connect(env(ctx, time, vel * 0.15 * tone, 0.006)).connect(out);
      return amp;
    }
    case "SD": {
      const length = 0.18 * decay;
      const snappy = p.snappy / 100;
      const a = osc(ctx, "sine", 180 * tuneRatio, time, time + length + 0.05);
      const b = osc(ctx, "sine", 330 * tuneRatio, time, time + length + 0.05);
      const bodyAmp = env(ctx, time, vel * 0.5, length * 0.7);
      a.connect(bodyAmp); b.connect(bodyAmp); bodyAmp.connect(out);
      const n = noise(ctx, time, time + length + 0.1);
      const hp = filter(ctx, "highpass", 1200 + tone * 2500);
      const nAmp = env(ctx, time, vel * (0.2 + snappy * 0.6), length * (0.6 + snappy * 0.8));
      n.connect(hp).connect(nAmp).connect(out);
      return nAmp;
    }
    case "LT": case "MT": case "HT": {
      const base = voice === "LT" ? 88 : voice === "MT" ? 128 : 176;
      const length = (voice === "LT" ? 0.38 : voice === "MT" ? 0.3 : 0.24) * decay;
      const body = osc(ctx, "sine", base * tuneRatio, time, time + length + 0.05);
      body.frequency.setValueAtTime(base * tuneRatio * 1.25, time);
      body.frequency.exponentialRampToValueAtTime(base * tuneRatio, time + 0.08);
      const amp = env(ctx, time, vel * 0.8, length);
      body.connect(amp).connect(out);
      return amp;
    }
    case "RS": {
      const a = osc(ctx, "square", 1700 * tuneRatio, time, time + 0.04);
      const b = osc(ctx, "sine", 480 * tuneRatio, time, time + 0.04);
      const bp = filter(ctx, "bandpass", 1800, 2);
      const amp = env(ctx, time, vel * 0.5, 0.025 * decay);
      a.connect(bp); b.connect(amp); bp.connect(amp); amp.connect(out);
      return amp;
    }
    case "CP": {
      const n = noise(ctx, time, time + 0.5 * decay + 0.1);
      const bp = filter(ctx, "bandpass", 1100 + tone * 600, 1.2);
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.0001, time);
      [0, 0.011, 0.022].forEach(offset => {
        amp.gain.setValueAtTime(vel * 0.9, time + offset);
        amp.gain.exponentialRampToValueAtTime(0.05, time + offset + 0.009);
      });
      amp.gain.setValueAtTime(vel * 0.7, time + 0.033);
      amp.gain.exponentialRampToValueAtTime(0.0001, time + 0.033 + 0.22 * decay);
      n.connect(bp).connect(amp).connect(out);
      return amp;
    }
    case "CB": {
      const length = 0.32 * decay;
      const bp = filter(ctx, "bandpass", 2600, 1.5);
      const amp = env(ctx, time, vel * 0.45, length);
      osc(ctx, "square", 540 * tuneRatio, time, time + length + 0.05).connect(bp);
      osc(ctx, "square", 800 * tuneRatio, time, time + length + 0.05).connect(bp);
      bp.connect(amp).connect(out);
      return amp;
    }
    case "CH": case "OH": case "CY": {
      const length = (voice === "CH" ? 0.05 : voice === "OH" ? 0.32 : 0.9) * decay;
      const bp = filter(ctx, "bandpass", voice === "CY" ? 7000 : 10000, 1);
      const hp = filter(ctx, "highpass", voice === "CY" ? 5000 + tone * 2000 : 7000 + tone * 2000);
      const amp = env(ctx, time, vel * (voice === "CY" ? 0.5 : 0.6), length);
      metal(ctx, time, time + length + 0.05, tuneRatio, bp);
      bp.connect(hp).connect(amp).connect(out);
      return amp;
    }
    case "CL": {
      const body = osc(ctx, "sine", 2500 * tuneRatio, time, time + 0.05);
      const amp = env(ctx, time, vel * 0.5, 0.025 * decay);
      body.connect(amp).connect(out);
      return amp;
    }
    default:
      return null;
  }
}

function hit909({ ctx, out, time, vel, p, tuneRatio, decay, voice }: HitArgs): GainNode | null {
  const tone = p.tone / 100;
  switch (voice) {
    case "BD": {
      const length = 0.32 * decay + 0.08;
      const body = osc(ctx, "sine", 54 * tuneRatio, time, time + length + 0.05);
      body.frequency.setValueAtTime(54 * tuneRatio * 4, time);
      body.frequency.exponentialRampToValueAtTime(54 * tuneRatio * 1.15, time + 0.03);
      body.frequency.exponentialRampToValueAtTime(54 * tuneRatio, time + 0.12);
      const shaper = ctx.createWaveShaper();
      const curve = new Float32Array(1024);
      for (let i = 0; i < curve.length; i += 1) { const x = i / 511.5 - 1; curve[i] = Math.tanh(x * 2.2); }
      shaper.curve = curve;
      const amp = env(ctx, time, vel * 1.0, length);
      body.connect(shaper).connect(amp).connect(out);
      const n = noise(ctx, time, time + 0.02);
      const lp = filter(ctx, "lowpass", 3000 + tone * 5000);
      n.connect(lp).connect(env(ctx, time, vel * 0.35 * (0.3 + tone), 0.008)).connect(out);
      return amp;
    }
    case "SD": {
      const length = 0.22 * decay;
      const snappy = p.snappy / 100;
      const a = osc(ctx, "triangle", 190 * tuneRatio, time, time + length + 0.05);
      const b = osc(ctx, "triangle", 330 * tuneRatio, time, time + length + 0.05);
      a.frequency.exponentialRampToValueAtTime(160 * tuneRatio, time + 0.05);
      const bodyAmp = env(ctx, time, vel * 0.55, length * 0.5);
      a.connect(bodyAmp); b.connect(bodyAmp); bodyAmp.connect(out);
      const n = noise(ctx, time, time + length + 0.1);
      const hp = filter(ctx, "highpass", 900);
      const lp = filter(ctx, "lowpass", 6000 + tone * 6000);
      const nAmp = env(ctx, time, vel * (0.25 + snappy * 0.6), length * (0.7 + snappy));
      n.connect(hp).connect(lp).connect(nAmp).connect(out);
      return nAmp;
    }
    case "LT": case "MT": case "HT": {
      const base = voice === "LT" ? 100 : voice === "MT" ? 145 : 195;
      const length = (voice === "LT" ? 0.42 : voice === "MT" ? 0.34 : 0.28) * decay;
      const body = osc(ctx, "sine", base * tuneRatio, time, time + length + 0.05);
      body.frequency.setValueAtTime(base * tuneRatio * 1.9, time);
      body.frequency.exponentialRampToValueAtTime(base * tuneRatio, time + 0.1);
      const amp = env(ctx, time, vel * 0.8, length);
      body.connect(amp).connect(out);
      const n = noise(ctx, time, time + 0.05);
      n.connect(filter(ctx, "lowpass", 2500)).connect(env(ctx, time, vel * 0.1, 0.03)).connect(out);
      return amp;
    }
    case "RS": {
      const a = osc(ctx, "triangle", 1900 * tuneRatio, time, time + 0.04);
      const b = osc(ctx, "triangle", 820 * tuneRatio, time, time + 0.04);
      const hp = filter(ctx, "highpass", 600);
      const amp = env(ctx, time, vel * 0.55, 0.02 * decay);
      a.connect(hp); b.connect(hp); hp.connect(amp).connect(out);
      return amp;
    }
    case "CP": {
      const n = noise(ctx, time, time + 0.6 * decay + 0.1);
      const bp = filter(ctx, "bandpass", 1300 + tone * 700, 1.1);
      const amp = ctx.createGain();
      amp.gain.setValueAtTime(0.0001, time);
      [0, 0.008, 0.016, 0.024].forEach(offset => {
        amp.gain.setValueAtTime(vel * 0.85, time + offset);
        amp.gain.exponentialRampToValueAtTime(0.04, time + offset + 0.007);
      });
      amp.gain.setValueAtTime(vel * 0.65, time + 0.032);
      amp.gain.exponentialRampToValueAtTime(0.0001, time + 0.032 + 0.3 * decay);
      n.connect(bp).connect(amp).connect(out);
      return amp;
    }
    case "CH": case "OH": case "CR": case "RD": {
      const length = (voice === "CH" ? 0.06 : voice === "OH" ? 0.4 : voice === "CR" ? 1.4 : 1.1) * decay;
      const hp = filter(ctx, "highpass", voice === "RD" ? 4500 : 6500 + tone * 2500);
      const amp = env(ctx, time, vel * (voice === "RD" ? 0.35 : 0.5), length);
      const n = noise(ctx, time, time + length + 0.05);
      const nGain = ctx.createGain();
      nGain.gain.value = voice === "RD" ? 0.25 : 0.7;
      n.connect(nGain).connect(hp);
      const bp = filter(ctx, "bandpass", voice === "RD" ? 6000 : 9000, 0.8);
      metal(ctx, time, time + length + 0.05, tuneRatio * (voice === "RD" ? 1.4 : 1.1), bp);
      bp.connect(hp);
      hp.connect(amp).connect(out);
      return amp;
    }
    default:
      return null;
  }
}

class DrumRuntime implements EngineRuntime {
  private params: Record<string, number>;
  private readonly bus: GainNode;
  private readonly drive: WaveShaperNode;
  /** Headroom before the drive stage so stacked hits do not hard-clip. */
  private readonly input: GainNode;
  private openHat: GainNode | null = null;

  constructor(
    readonly engineId: EngineId,
    private readonly context: BaseAudioContext,
    output: AudioNode,
    params: Record<string, number>,
    private readonly voices: string[],
    private readonly hit: (args: HitArgs) => GainNode | null,
  ) {
    this.params = params;
    this.bus = context.createGain();
    this.drive = context.createWaveShaper();
    this.input = context.createGain();
    this.input.gain.value = 0.35;
    this.input.connect(this.drive);
    this.drive.connect(this.bus);
    this.bus.connect(output);
    this.applyGlobals();
  }

  private applyGlobals() {
    this.bus.gain.setValueAtTime(this.params.level / 100, this.context.currentTime);
    const amount = 0.5 + this.params.drive / 100 * 8;
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i += 1) {
      const x = i / 511.5 - 1;
      curve[i] = Math.tanh(x * amount) / Math.tanh(amount);
    }
    this.drive.curve = curve;
  }

  setParams(params: Record<string, number>) {
    this.params = params;
    this.applyGlobals();
  }

  /** Plays a voice by index (sequencer path). */
  triggerVoice(voiceIndex: number, velocity: number, time: number) {
    const voice = this.voices[voiceIndex];
    if (!voice) return;
    const level = (this.params[`lv${voiceIndex}`] ?? 80) / 100;
    if (level <= 0) return;
    if (voice === "CH" && this.openHat) {
      this.openHat.gain.cancelScheduledValues(time);
      this.openHat.gain.setTargetAtTime(0.0001, time, 0.004);
      this.openHat = null;
    }
    const amp = this.hit({
      ctx: this.context,
      out: this.input,
      time,
      vel: (velocity / 127) * level,
      p: this.params,
      tuneRatio: Math.pow(2, this.params.tune / 12),
      decay: this.params.decay / 100,
      voice,
    });
    if (voice === "OH" && amp) this.openHat = amp;
  }

  trigger(event: NoteTrigger) {
    const index = drumVoiceForNote(this.voices, event.note);
    if (index >= 0) this.triggerVoice(index, event.velocity, event.time);
  }

  noteOn(note: number, velocity: number, time: number) {
    this.trigger({ note, velocity, time, duration: 0.1 });
  }

  noteOff() { /* one-shot voices */ }
  bend() { /* unpitched */ }
  allNotesOff() { /* one-shot voices decay on their own */ }

  dispose() {
    this.bus.disconnect();
  }
}

const preset = (specs: EngineParamSpec[]) => (id: string, name: string, params: Record<string, number>): EnginePreset => ({ id, name, params: resolveParams(specs, params) });
const p808 = preset(KIT808_PARAMS);
const p909 = preset(KIT909_PARAMS);

export const KIT808_PRESETS: EnginePreset[] = [
  p808("boom", "Long Boom", { decay: 170, tone: 35, lv0: 95 }),
  p808("tight", "Tight", { decay: 60, tone: 60, snappy: 70 }),
  p808("hiphop", "Hip-Hop", { decay: 120, tone: 40, snappy: 55, drive: 20, tune: -2 }),
  p808("electro", "Electro", { decay: 90, tone: 75, snappy: 80, lv7: 90, lv11: 90 }),
  p808("dusty", "Dusty", { decay: 100, tone: 20, drive: 45, level: 70 }),
];

export const KIT909_PRESETS: EnginePreset[] = [
  p909("house", "House", { decay: 100, tone: 55, snappy: 60 }),
  p909("techno", "Techno Drive", { decay: 80, tone: 70, snappy: 50, drive: 55 }),
  p909("garage", "Garage", { decay: 110, tone: 45, snappy: 75, tune: 1 }),
  p909("hard", "Hard", { decay: 70, tone: 85, snappy: 40, drive: 80, lv0: 100 }),
  p909("soft", "Soft", { decay: 130, tone: 30, snappy: 35, level: 65 }),
];

export function isDrumRuntime(runtime: EngineRuntime | undefined | null): runtime is DrumRuntime {
  return runtime instanceof DrumRuntime;
}

export const kit808Engine: EngineDefinition = {
  id: "kit808",
  name: "KIT 8",
  descriptor: "808-style analog drum kit",
  kind: "drums",
  baseNote: 36,
  params: KIT808_PARAMS,
  presets: KIT808_PRESETS,
  voices: KIT808_VOICES,
  async create({ context, output, patch }) {
    return new DrumRuntime("kit808", context, output, resolveParams(KIT808_PARAMS, patch.params), KIT808_VOICES, hit808);
  },
};

export const kit909Engine: EngineDefinition = {
  id: "kit909",
  name: "KIT 9",
  descriptor: "909-style drum kit",
  kind: "drums",
  baseNote: 36,
  params: KIT909_PARAMS,
  presets: KIT909_PRESETS,
  voices: KIT909_VOICES,
  async create({ context, output, patch }) {
    return new DrumRuntime("kit909", context, output, resolveParams(KIT909_PARAMS, patch.params), KIT909_VOICES, hit909);
  },
};
