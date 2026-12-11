import { resolveParams, WorkletEngineRuntime, ensureWorkletModule, type EngineDefinition, type EngineParamSpec, type EnginePreset } from "./types";

const ACID_PARAMS: EngineParamSpec[] = [
  { id: "waveform", label: "WAVE", min: 0, max: 1, step: 1, default: 0, options: ["SAW", "SQUARE"] },
  { id: "cutoff", label: "CUTOFF", min: 0, max: 100, step: 1, default: 35 },
  { id: "resonance", label: "RESO", min: 0, max: 100, step: 1, default: 70 },
  { id: "envmod", label: "ENV MOD", min: 0, max: 100, step: 1, default: 60 },
  { id: "decay", label: "DECAY MS", min: 60, max: 2500, step: 10, default: 600 },
  { id: "accent", label: "ACCENT", min: 0, max: 100, step: 1, default: 70 },
  { id: "slide", label: "SLIDE MS", min: 10, max: 250, step: 1, default: 60 },
  { id: "drive", label: "DRIVE", min: 0, max: 100, step: 1, default: 20 },
  { id: "transpose", label: "TRANSPOSE", min: -24, max: 24, step: 1, default: 0 },
  { id: "level", label: "LEVEL", min: 0, max: 100, step: 1, default: 80 },
];

const preset = (id: string, name: string, params: Record<string, number>): EnginePreset => ({ id, name, params: resolveParams(ACID_PARAMS, params) });

export const ACID_PRESETS: EnginePreset[] = [
  preset("classic-squelch", "Classic Squelch", { cutoff: 32, resonance: 78, envmod: 66, decay: 520, accent: 75 }),
  preset("rubber-sub", "Rubber Sub", { cutoff: 18, resonance: 35, envmod: 30, decay: 900, accent: 40, drive: 10 }),
  preset("screamer", "Screamer", { cutoff: 46, resonance: 92, envmod: 82, decay: 300, accent: 95, drive: 70 }),
  preset("square-hollow", "Square Hollow", { waveform: 1, cutoff: 40, resonance: 60, envmod: 50, decay: 700, accent: 60 }),
  preset("long-slide", "Long Slide", { cutoff: 28, resonance: 72, envmod: 58, decay: 1200, slide: 160, accent: 70 }),
  preset("dub-low", "Dub Low", { waveform: 1, cutoff: 12, resonance: 20, envmod: 20, decay: 1600, accent: 30, transpose: -12 }),
];

export const acidEngine: EngineDefinition = {
  id: "acid",
  name: "ACID",
  descriptor: "303-style bass · slide / accent",
  kind: "melodic",
  baseNote: 36,
  params: ACID_PARAMS,
  presets: ACID_PRESETS,
  async create({ context, output, patch }) {
    await ensureWorkletModule(context, "1999-acid-processor.js");
    return new WorkletEngineRuntime("acid", context, output, "salaryman-1999-acid", resolveParams(ACID_PARAMS, patch.params));
  },
};
