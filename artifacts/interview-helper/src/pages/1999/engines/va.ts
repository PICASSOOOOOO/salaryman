import { midiToFrequency, resolveParams, type EngineDefinition, type EngineParamSpec, type EnginePreset, type EngineRuntime, type NoteTrigger } from "./types";

const WAVES: OscillatorType[] = ["sawtooth", "square", "triangle", "sine"];
const WAVE_LABELS = ["SAW", "SQUARE", "TRI", "SINE"];

const VA_PARAMS: EngineParamSpec[] = [
  { id: "osc1_wave", label: "OSC1", min: 0, max: 3, step: 1, default: 0, options: WAVE_LABELS, group: "OSC" },
  { id: "osc2_wave", label: "OSC2", min: 0, max: 3, step: 1, default: 1, options: WAVE_LABELS, group: "OSC" },
  { id: "osc2_semi", label: "OSC2 SEMI", min: -24, max: 24, step: 1, default: 0, group: "OSC" },
  { id: "osc2_detune", label: "DETUNE ¢", min: 0, max: 50, step: 1, default: 7, group: "OSC" },
  { id: "osc_mix", label: "MIX", min: 0, max: 100, step: 1, default: 50, group: "OSC" },
  { id: "sub", label: "SUB", min: 0, max: 100, step: 1, default: 0, group: "OSC" },
  { id: "noise", label: "NOISE", min: 0, max: 100, step: 1, default: 0, group: "OSC" },
  { id: "cutoff", label: "CUTOFF", min: 0, max: 100, step: 1, default: 55, group: "FILTER" },
  { id: "resonance", label: "RESO", min: 0, max: 100, step: 1, default: 20, group: "FILTER" },
  { id: "filter_env", label: "ENV AMT", min: 0, max: 100, step: 1, default: 40, group: "FILTER" },
  { id: "filter_attack", label: "F ATK MS", min: 1, max: 3000, step: 1, default: 5, group: "FILTER" },
  { id: "filter_decay", label: "F DEC MS", min: 10, max: 5000, step: 1, default: 400, group: "FILTER" },
  { id: "filter_sustain", label: "F SUS", min: 0, max: 100, step: 1, default: 30, group: "FILTER" },
  { id: "amp_attack", label: "A ATK MS", min: 1, max: 4000, step: 1, default: 5, group: "AMP" },
  { id: "amp_decay", label: "A DEC MS", min: 10, max: 5000, step: 1, default: 600, group: "AMP" },
  { id: "amp_sustain", label: "A SUS", min: 0, max: 100, step: 1, default: 70, group: "AMP" },
  { id: "amp_release", label: "A REL MS", min: 5, max: 6000, step: 1, default: 250, group: "AMP" },
  { id: "lfo_rate", label: "LFO HZ", min: 0.1, max: 20, step: 0.1, default: 4, group: "LFO" },
  { id: "lfo_pitch", label: "VIBRATO ¢", min: 0, max: 100, step: 1, default: 0, group: "LFO" },
  { id: "lfo_filter", label: "LFO→FILT", min: 0, max: 100, step: 1, default: 0, group: "LFO" },
  { id: "transpose", label: "TRANSPOSE", min: -24, max: 24, step: 1, default: 0, group: "GLOBAL" },
  { id: "level", label: "LEVEL", min: 0, max: 100, step: 1, default: 75, group: "GLOBAL" },
];

const preset = (id: string, name: string, params: Record<string, number>): EnginePreset => ({ id, name, params: resolveParams(VA_PARAMS, params) });

export const VA_PRESETS: EnginePreset[] = [
  preset("fat-saw", "Fat Saw", { osc1_wave: 0, osc2_wave: 0, osc2_detune: 14, cutoff: 62, filter_env: 35 }),
  preset("square-lead", "Square Lead", { osc1_wave: 1, osc2_wave: 1, osc2_semi: 12, osc2_detune: 4, osc_mix: 35, cutoff: 70, resonance: 30, lfo_pitch: 12, lfo_rate: 5.5 }),
  preset("warm-pad", "Warm Pad", { osc1_wave: 0, osc2_wave: 2, osc2_detune: 18, cutoff: 40, filter_env: 25, filter_attack: 1200, filter_decay: 2500, amp_attack: 900, amp_decay: 2000, amp_sustain: 85, amp_release: 2200, lfo_filter: 15, lfo_rate: 0.4 }),
  preset("sub-bass", "Sub Bass", { osc1_wave: 1, osc2_wave: 3, osc_mix: 40, sub: 80, cutoff: 25, resonance: 10, filter_env: 30, filter_decay: 250, amp_decay: 400, amp_sustain: 80, amp_release: 80, transpose: -12 }),
  preset("pluck", "Pluck", { osc1_wave: 0, osc2_wave: 1, osc2_detune: 9, cutoff: 22, resonance: 45, filter_env: 70, filter_decay: 180, filter_sustain: 0, amp_decay: 350, amp_sustain: 0, amp_release: 200 }),
  preset("brass-swell", "Brass Swell", { osc1_wave: 0, osc2_wave: 0, osc2_detune: 10, cutoff: 30, resonance: 15, filter_env: 55, filter_attack: 120, filter_decay: 700, filter_sustain: 55, amp_attack: 60, amp_sustain: 90 }),
  preset("noise-sweep", "Noise Sweep", { osc1_wave: 3, osc2_wave: 3, osc_mix: 0, noise: 80, cutoff: 20, resonance: 70, filter_env: 80, filter_attack: 1500, filter_decay: 2000, amp_attack: 400, amp_release: 1500 }),
];

type VaVoice = {
  note: number;
  nodes: AudioScheduledSourceNode[];
  amp: GainNode;
  filters: BiquadFilterNode[];
  links: [AudioNode, AudioParam][];
  held: boolean;
  endsAt: number;
  cleanup: boolean;
};

const noiseBuffers = new WeakMap<BaseAudioContext, AudioBuffer>();
export function getNoiseBuffer(context: BaseAudioContext): AudioBuffer {
  let buffer = noiseBuffers.get(context);
  if (!buffer) {
    buffer = context.createBuffer(1, Math.ceil(context.sampleRate), context.sampleRate);
    const data = buffer.getChannelData(0);
    let seed = 0x1999;
    for (let i = 0; i < data.length; i += 1) {
      seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
      data[i] = ((seed >>> 0) / 4294967295) * 2 - 1;
    }
    noiseBuffers.set(context, buffer);
  }
  return buffer;
}

const MAX_VOICES = 12;

class VaRuntime implements EngineRuntime {
  readonly engineId = "va" as const;
  private params: Record<string, number>;
  private voices: VaVoice[] = [];
  private readonly bendSource: ConstantSourceNode;
  private readonly lfo: OscillatorNode;
  private readonly lfoPitch: GainNode;
  private readonly lfoFilter: GainNode;
  private readonly bus: GainNode;

  constructor(private readonly context: BaseAudioContext, output: AudioNode, params: Record<string, number>) {
    this.params = params;
    this.bus = context.createGain();
    this.bus.connect(output);
    this.bendSource = context.createConstantSource();
    this.bendSource.offset.value = 0;
    this.bendSource.start();
    this.lfo = context.createOscillator();
    this.lfo.type = "triangle";
    this.lfoPitch = context.createGain();
    this.lfoFilter = context.createGain();
    this.lfo.connect(this.lfoPitch);
    this.lfo.connect(this.lfoFilter);
    this.lfo.start();
    this.applyGlobals();
  }

  private applyGlobals() {
    const p = this.params;
    const t = this.context.currentTime;
    this.bus.gain.setValueAtTime(p.level / 100 * 0.32, t);
    this.lfo.frequency.setValueAtTime(p.lfo_rate, t);
    this.lfoPitch.gain.setValueAtTime(p.lfo_pitch, t);
    this.lfoFilter.gain.setValueAtTime(p.lfo_filter * 24, t);
  }

  setParams(params: Record<string, number>) {
    this.params = params;
    this.applyGlobals();
  }

  private start(note: number, velocity: number, time: number): VaVoice {
    const ctx = this.context;
    const p = this.params;
    this.voices = this.voices.filter(voice => voice.endsAt > ctx.currentTime);
    if (this.voices.length >= MAX_VOICES) {
      const oldest = this.voices.shift()!;
      this.release(oldest, time, 0.01);
    }
    const freq = midiToFrequency(note + p.transpose);
    const amp = ctx.createGain();
    const filterA = ctx.createBiquadFilter();
    const filterB = ctx.createBiquadFilter();
    filterA.type = "lowpass";
    filterB.type = "lowpass";
    const q = 0.7 + Math.pow(p.resonance / 100, 2) * 18;
    filterA.Q.setValueAtTime(q, time);
    filterB.Q.setValueAtTime(0.7, time);
    const base = 40 * Math.pow(2, (p.cutoff / 100) * 9);
    const peak = Math.min(18000, base * Math.pow(2, (p.filter_env / 100) * 6 * (0.6 + 0.4 * velocity / 127)));
    const sustainF = base + (peak - base) * (p.filter_sustain / 100);
    const links: [AudioNode, AudioParam][] = [];
    for (const filter of [filterA, filterB]) {
      filter.frequency.setValueAtTime(base, time);
      filter.frequency.linearRampToValueAtTime(peak, time + p.filter_attack / 1000);
      filter.frequency.setTargetAtTime(Math.max(20, sustainF), time + p.filter_attack / 1000, p.filter_decay / 1000 / 3);
      this.lfoFilter.connect(filter.detune);
      links.push([this.lfoFilter, filter.detune]);
    }
    filterA.connect(filterB);
    filterB.connect(amp);
    amp.connect(this.bus);

    const level = 0.35 + 0.65 * (velocity / 127);
    const attack = p.amp_attack / 1000;
    amp.gain.setValueAtTime(0.0001, time);
    amp.gain.linearRampToValueAtTime(level, time + attack);
    amp.gain.setTargetAtTime(Math.max(0.0001, level * p.amp_sustain / 100), time + attack, p.amp_decay / 1000 / 3);

    const nodes: AudioScheduledSourceNode[] = [];
    const addOsc = (wave: number, frequency: number, detune: number, gainValue: number) => {
      if (gainValue <= 0) return;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = WAVES[wave] ?? "sawtooth";
      osc.frequency.setValueAtTime(frequency, time);
      osc.detune.setValueAtTime(detune, time);
      this.bendSource.connect(osc.detune);
      this.lfoPitch.connect(osc.detune);
      links.push([this.bendSource, osc.detune], [this.lfoPitch, osc.detune]);
      gain.gain.value = gainValue;
      osc.connect(gain);
      gain.connect(filterA);
      osc.start(time);
      nodes.push(osc);
    };
    const mix = p.osc_mix / 100;
    addOsc(p.osc1_wave, freq, -p.osc2_detune / 2, 1 - mix);
    addOsc(p.osc2_wave, freq * Math.pow(2, p.osc2_semi / 12), p.osc2_detune / 2, mix);
    addOsc(1, freq / 2, 0, p.sub / 100 * 0.8);
    if (p.noise > 0) {
      const noise = ctx.createBufferSource();
      noise.buffer = getNoiseBuffer(ctx);
      noise.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = p.noise / 100 * 0.6;
      noise.connect(gain);
      gain.connect(filterA);
      noise.start(time);
      nodes.push(noise);
    }
    const voice: VaVoice = { note, nodes, amp, filters: [filterA, filterB], links, held: true, endsAt: Number.POSITIVE_INFINITY, cleanup: false };
    this.voices.push(voice);
    return voice;
  }

  private release(voice: VaVoice, time: number, releaseOverride?: number) {
    const releaseSec = releaseOverride ?? this.params.amp_release / 1000;
    voice.held = false;
    // Hold whatever level the attack/decay reached; a plain cancel would drop
    // an unfinished attack ramp and silence short notes on slow-attack patches.
    const gain = voice.amp.gain as AudioParam & { cancelAndHoldAtTime?: (time: number) => AudioParam };
    if (typeof gain.cancelAndHoldAtTime === "function") gain.cancelAndHoldAtTime(time);
    else gain.cancelScheduledValues(time);
    voice.amp.gain.setTargetAtTime(0.0001, time, Math.max(0.002, releaseSec / 4));
    const stopAt = time + releaseSec + 0.05;
    voice.endsAt = stopAt;
    voice.nodes.forEach(node => { try { node.stop(stopAt); } catch { /* already stopped */ } });
    if (voice.cleanup || !voice.nodes[0]) return;
    voice.cleanup = true;
    voice.nodes[0].addEventListener("ended", () => {
      voice.links.forEach(([source, param]) => { try { source.disconnect(param); } catch { /* already gone */ } });
      voice.amp.disconnect();
      voice.filters.forEach(filter => filter.disconnect());
    });
  }

  trigger(event: NoteTrigger) {
    const voice = this.start(event.note, event.velocity, event.time);
    this.release(voice, event.time + Math.max(0.01, event.duration));
  }

  noteOn(note: number, velocity: number, time: number) {
    this.start(note, velocity, time);
  }

  noteOff(note: number, time: number) {
    const voice = this.voices.find(candidate => candidate.note === note && candidate.held);
    if (voice) this.release(voice, time);
  }

  bend(semitones: number, time: number) {
    this.bendSource.offset.setTargetAtTime(semitones * 100, time, 0.005);
  }

  allNotesOff(time: number) {
    this.voices.forEach(voice => this.release(voice, time, 0.02));
    this.voices = [];
  }

  dispose() {
    this.allNotesOff(this.context.currentTime);
    try { this.bendSource.stop(); this.lfo.stop(); } catch { /* already stopped */ }
    this.bus.disconnect();
  }
}

export const vaEngine: EngineDefinition = {
  id: "va",
  name: "ANALOG",
  descriptor: "Virtual analog · 2 osc + sub + noise",
  kind: "melodic",
  baseNote: 48,
  params: VA_PARAMS,
  presets: VA_PRESETS,
  async create({ context, output, patch }) {
    return new VaRuntime(context, output, resolveParams(VA_PARAMS, patch.params));
  },
};
