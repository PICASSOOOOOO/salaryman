// Shared contracts for 1999's original engine packs.
// Every engine here is written from scratch for SALARYMAN on Web Audio /
// AudioWorklet. None of it is derived from manufacturer firmware, ROM dumps,
// samples or GPL-licensed source.

export type EngineId = "fm6" | "va" | "acid" | "kit808" | "kit909" | "breaks";
export type EngineKind = "melodic" | "drums" | "slicer";

export type EngineParamSpec = {
  id: string;
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
  /** Optional value labels for stepped/enum parameters (index = value - min). */
  options?: string[];
  group?: string;
};

export type EnginePatch = { presetId: string; params: Record<string, number> };

export type EnginePreset = { id: string; name: string; params: Record<string, number> };

export type NoteTrigger = {
  note: number;
  velocity: number; // 1..127
  time: number; // AudioContext time
  duration: number; // seconds the gate is held
  accent?: boolean;
  slide?: boolean;
};

/** A running instance of an engine bound to one track's channel strip. */
export interface EngineRuntime {
  readonly engineId: EngineId;
  /** Sequenced note with a known length. */
  trigger(event: NoteTrigger): void;
  /** Live (held) note from a MIDI controller. */
  noteOn(note: number, velocity: number, time: number): void;
  noteOff(note: number, time: number): void;
  /** Pitch bend in semitones (live only). */
  bend(semitones: number, time: number): void;
  setParams(params: Record<string, number>): void;
  allNotesOff(time: number): void;
  /** Offline renders defer worklet creation until every event is known. */
  flush?(): void;
  dispose(): void;
}

export type EngineCreateOptions = {
  context: BaseAudioContext;
  output: AudioNode;
  patch: EnginePatch;
  /** Extra data some engines need (break slicer audio). */
  buffer?: AudioBuffer | null;
  bars?: number;
  slices?: number;
  bpm?: number;
  beatsPerBar?: number;
};

export type EngineDefinition = {
  id: EngineId;
  name: string;
  descriptor: string;
  kind: EngineKind;
  /** MIDI note used for unpitched or default steps. */
  baseNote: number;
  params: EngineParamSpec[];
  presets: EnginePreset[];
  /** Drum kits and the slicer expose named voices in the pad grid. */
  voices?: string[];
  create(options: EngineCreateOptions): Promise<EngineRuntime>;
};

export function clampParam(spec: EngineParamSpec, value: unknown): number {
  const number = typeof value === "number" && Number.isFinite(value) ? value : spec.default;
  const clamped = Math.max(spec.min, Math.min(spec.max, number));
  return spec.step >= 1 ? Math.round(clamped) : clamped;
}

export function resolveParams(specs: EngineParamSpec[], params: Record<string, number> | undefined): Record<string, number> {
  const resolved: Record<string, number> = {};
  for (const spec of specs) resolved[spec.id] = clampParam(spec, params?.[spec.id]);
  return resolved;
}

export function midiToFrequency(note: number): number {
  return 440 * Math.pow(2, (note - 69) / 12);
}

const workletModules = new WeakMap<BaseAudioContext, Map<string, Promise<void>>>();

/** Loads a processor module once per context. */
export async function ensureWorkletModule(context: BaseAudioContext, file: string): Promise<void> {
  if (!context.audioWorklet || typeof AudioWorkletNode === "undefined") {
    throw new Error("This engine needs a browser with AudioWorklet support.");
  }
  let modules = workletModules.get(context);
  if (!modules) {
    modules = new Map();
    workletModules.set(context, modules);
  }
  let pending = modules.get(file);
  if (!pending) {
    const base = typeof import.meta !== "undefined" && import.meta.env?.BASE_URL ? import.meta.env.BASE_URL : "/";
    const url = new URL(`${base}${file}`, typeof window !== "undefined" ? window.location.href : "http://localhost/");
    pending = context.audioWorklet.addModule(url.href);
    modules.set(file, pending);
  }
  try {
    await pending;
  } catch (error) {
    modules.delete(file);
    throw new Error(error instanceof Error ? `${file} failed to load: ${error.message}` : `${file} failed to load.`);
  }
}

export type WorkletEvent =
  | { type: "on"; time: number; note: number; velocity: number; accent?: boolean; slide?: boolean }
  | { type: "off"; time: number; note: number }
  | { type: "bend"; time: number; semitones: number }
  | { type: "panic"; time: number };

/**
 * Bridges an AudioWorklet synth. Live contexts post timestamped events; offline
 * renders collect them and hand the full list to the processor at creation,
 * because port messages are not guaranteed to arrive before rendering starts.
 */
export class WorkletEngineRuntime implements EngineRuntime {
  private node: AudioWorkletNode | null = null;
  private pending: WorkletEvent[] = [];
  private params: Record<string, number>;
  private readonly offline: boolean;

  constructor(
    readonly engineId: EngineId,
    private readonly context: BaseAudioContext,
    private readonly output: AudioNode,
    private readonly processorName: string,
    params: Record<string, number>,
    private readonly extraOptions: Record<string, unknown> = {},
  ) {
    this.params = params;
    this.offline = typeof OfflineAudioContext !== "undefined" && context instanceof OfflineAudioContext;
    if (!this.offline) this.node = this.createNode([]);
  }

  private createNode(events: WorkletEvent[]): AudioWorkletNode {
    const node = new AudioWorkletNode(this.context, this.processorName, {
      numberOfInputs: 0,
      numberOfOutputs: 1,
      outputChannelCount: [1],
      processorOptions: { ...this.extraOptions, params: this.params, events },
    });
    node.connect(this.output);
    return node;
  }

  private send(event: WorkletEvent) {
    if (this.node) this.node.port.postMessage(event);
    else this.pending.push(event);
  }

  trigger(event: NoteTrigger) {
    this.send({ type: "on", time: event.time, note: event.note, velocity: event.velocity, accent: event.accent, slide: event.slide });
    this.send({ type: "off", time: event.time + Math.max(0.01, event.duration), note: event.note });
  }

  noteOn(note: number, velocity: number, time: number) { this.send({ type: "on", time, note, velocity }); }
  noteOff(note: number, time: number) { this.send({ type: "off", time, note }); }
  bend(semitones: number, time: number) { this.send({ type: "bend", time, semitones }); }
  allNotesOff(time: number) { this.send({ type: "panic", time }); }

  setParams(params: Record<string, number>) {
    this.params = params;
    this.node?.port.postMessage({ type: "params", params });
  }

  flush() {
    if (this.node || !this.offline) return;
    this.pending.sort((a, b) => a.time - b.time);
    this.node = this.createNode(this.pending);
    this.pending = [];
  }

  dispose() {
    this.node?.port.postMessage({ type: "panic", time: 0 });
    this.node?.disconnect();
    this.node = null;
  }
}
