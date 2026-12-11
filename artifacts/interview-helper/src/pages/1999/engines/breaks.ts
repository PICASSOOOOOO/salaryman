import { resolveParams, type EngineDefinition, type EngineParamSpec, type EnginePreset, type EngineRuntime, type NoteTrigger } from "./types";

// Break slicer: fits a user-supplied loop to the session tempo, cuts it into
// equal slices and plays one slice per sequencer step (mono, choked).

export const BREAK_SLICE_BASE_NOTE = 36;

const BREAK_PARAMS: EngineParamSpec[] = [
  { id: "tune", label: "TUNE", min: -12, max: 12, step: 1, default: 0 },
  { id: "gate", label: "GATE %", min: 10, max: 100, step: 1, default: 100 },
  { id: "tone", label: "TONE", min: 0, max: 100, step: 1, default: 100 },
  { id: "reverse", label: "REVERSE", min: 0, max: 1, step: 1, default: 0, options: ["OFF", "ON"] },
  { id: "crush", label: "CRUSH", min: 0, max: 100, step: 1, default: 0 },
  { id: "level", label: "LEVEL", min: 0, max: 100, step: 1, default: 85 },
];

const preset = (id: string, name: string, params: Record<string, number>): EnginePreset => ({ id, name, params: resolveParams(BREAK_PARAMS, params) });

export const BREAK_PRESETS: EnginePreset[] = [
  preset("straight", "Straight", {}),
  preset("tight-chop", "Tight Chop", { gate: 55 }),
  preset("pitched-down", "Pitched Down", { tune: -4, tone: 70 }),
  preset("dusty-sp", "Dusty", { tone: 45, crush: 45, gate: 85 }),
  preset("reverse-wash", "Reverse Wash", { reverse: 1, gate: 100, tone: 80 }),
];

/** Slice index for each of 16 steps; -1 leaves the step to the lane's step velocity only. */
export type BreakPatternName = "straight" | "reverse" | "half" | "stutter" | "shuffle";

export function generateSlicePattern(name: BreakPatternName, slices: number, seed = 1999): number[] {
  const steps = Array.from({ length: 16 }, (_, step) => Math.floor(step * slices / 16));
  switch (name) {
    case "reverse": return steps.map(slice => slices - 1 - slice);
    case "half": return steps.map((_, step) => Math.floor(Math.floor(step / 2) * slices / 16));
    case "stutter": return steps.map((slice, step) => (step % 4 === 3 ? steps[step - 1] : slice));
    case "shuffle": {
      let state = seed >>> 0 || 1;
      const random = () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4294967296; };
      return steps.map((slice, step) => (step % 4 === 0 ? slice : Math.floor(random() * slices)));
    }
    default: return steps;
  }
}

const reversedBuffers = new WeakMap<AudioBuffer, AudioBuffer>();
function reversedBuffer(context: BaseAudioContext, buffer: AudioBuffer): AudioBuffer {
  let reversed = reversedBuffers.get(buffer);
  if (!reversed) {
    reversed = context.createBuffer(buffer.numberOfChannels, buffer.length, buffer.sampleRate);
    for (let channel = 0; channel < buffer.numberOfChannels; channel += 1) {
      const source = buffer.getChannelData(channel);
      const target = reversed.getChannelData(channel);
      for (let i = 0, j = source.length - 1; i < source.length; i += 1, j -= 1) target[i] = source[j];
    }
    reversedBuffers.set(buffer, reversed);
  }
  return reversed;
}

export class BreakRuntime implements EngineRuntime {
  readonly engineId = "breaks" as const;
  private params: Record<string, number>;
  private readonly bus: GainNode;
  private readonly tone: BiquadFilterNode;
  private readonly crusher: WaveShaperNode;
  private current: { source: AudioBufferSourceNode; gain: GainNode } | null = null;
  private bpm: number;
  private beatsPerBar: number;

  constructor(
    private readonly context: BaseAudioContext,
    output: AudioNode,
    params: Record<string, number>,
    private buffer: AudioBuffer | null,
    private bars: number,
    private slices: number,
    bpm: number,
    beatsPerBar: number,
  ) {
    this.params = params;
    this.bpm = bpm;
    this.beatsPerBar = beatsPerBar;
    this.crusher = context.createWaveShaper();
    this.tone = context.createBiquadFilter();
    this.tone.type = "lowpass";
    this.bus = context.createGain();
    this.crusher.connect(this.tone).connect(this.bus).connect(output);
    this.applyGlobals();
  }

  private applyGlobals() {
    const t = this.context.currentTime;
    this.bus.gain.setValueAtTime(this.params.level / 100, t);
    this.tone.frequency.setValueAtTime(200 * Math.pow(100, this.params.tone / 100), t);
    const steps = Math.max(2, Math.round(256 * Math.pow(1 - this.params.crush / 100, 2.5)));
    const curve = new Float32Array(1024);
    for (let i = 0; i < curve.length; i += 1) {
      const x = i / 511.5 - 1;
      curve[i] = this.params.crush > 0 ? Math.round(x * steps) / steps : x;
    }
    this.crusher.curve = curve;
  }

  setParams(params: Record<string, number>) {
    this.params = params;
    this.applyGlobals();
  }

  setSource(buffer: AudioBuffer | null, bars: number, slices: number) {
    this.buffer = buffer;
    this.bars = bars;
    this.slices = slices;
  }

  setTempo(bpm: number, beatsPerBar: number) {
    this.bpm = bpm;
    this.beatsPerBar = beatsPerBar;
  }

  /** Rate that stretches the loop to exactly `bars` at the session tempo. */
  fitRate(): number {
    if (!this.buffer) return 1;
    const targetSeconds = this.bars * this.beatsPerBar * 60 / this.bpm;
    return this.buffer.duration / targetSeconds;
  }

  playSlice(slice: number, velocity: number, time: number, duration?: number) {
    if (!this.buffer || slice < 0 || slice >= this.slices) return;
    const rate = Math.max(0.0625, Math.min(16, this.fitRate() * Math.pow(2, this.params.tune / 12)));
    const sliceLength = this.buffer.duration / this.slices;
    const reverse = this.params.reverse >= 1;
    const buffer = reverse ? reversedBuffer(this.context, this.buffer) : this.buffer;
    const offset = reverse ? this.buffer.duration - (slice + 1) * sliceLength : slice * sliceLength;
    const naturalSeconds = sliceLength / rate;
    const playSeconds = Math.min(naturalSeconds, duration ?? naturalSeconds) * (this.params.gate / 100);

    if (this.current) {
      this.current.gain.gain.cancelScheduledValues(time);
      this.current.gain.gain.setTargetAtTime(0, time, 0.003);
      try { this.current.source.stop(time + 0.02); } catch { /* already stopped */ }
    }
    const source = this.context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = this.context.createGain();
    const level = velocity / 127;
    gain.gain.setValueAtTime(0, time);
    gain.gain.linearRampToValueAtTime(level, time + 0.002);
    gain.gain.setValueAtTime(level, time + Math.max(0.003, playSeconds - 0.004));
    gain.gain.linearRampToValueAtTime(0, time + Math.max(0.004, playSeconds));
    source.connect(gain).connect(this.crusher);
    source.start(time, Math.max(0, offset), sliceLength);
    source.stop(time + playSeconds + 0.01);
    this.current = { source, gain };
    source.onended = () => {
      gain.disconnect();
      if (this.current?.source === source) this.current = null;
    };
  }

  trigger(event: NoteTrigger) {
    this.playSlice(event.note - BREAK_SLICE_BASE_NOTE, event.velocity, event.time, event.duration);
  }

  noteOn(note: number, velocity: number, time: number) {
    this.playSlice(note - BREAK_SLICE_BASE_NOTE, velocity, time);
  }

  noteOff() { /* slices are one-shots */ }
  bend() { /* use TUNE */ }

  allNotesOff(time: number) {
    if (!this.current) return;
    this.current.gain.gain.cancelScheduledValues(time);
    this.current.gain.gain.setTargetAtTime(0, time, 0.003);
    try { this.current.source.stop(time + 0.02); } catch { /* already stopped */ }
    this.current = null;
  }

  dispose() {
    this.allNotesOff(this.context.currentTime);
    this.bus.disconnect();
  }
}

export const breaksEngine: EngineDefinition = {
  id: "breaks",
  name: "BREAKS",
  descriptor: "Break slicer · tempo-fit loop chops",
  kind: "slicer",
  baseNote: BREAK_SLICE_BASE_NOTE,
  params: BREAK_PARAMS,
  presets: BREAK_PRESETS,
  async create({ context, output, patch, buffer, bars = 1, slices = 16, bpm = 120, beatsPerBar = 4 }) {
    return new BreakRuntime(context, output, resolveParams(BREAK_PARAMS, patch.params), buffer ?? null, bars, slices, bpm, beatsPerBar);
  },
};
