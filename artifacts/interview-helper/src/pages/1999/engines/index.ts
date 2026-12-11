import { acidEngine } from "./acid";
import { breaksEngine, BREAK_SLICE_BASE_NOTE } from "./breaks";
import { drumNoteForVoice, kit808Engine, kit909Engine } from "./drums";
import { fm6Engine } from "./fm6";
import { resolveParams, type EngineDefinition, type EngineId, type EnginePatch, type NoteTrigger } from "./types";
import { vaEngine } from "./va";

export * from "./types";

export const ENGINE_PACKS: Record<EngineId, EngineDefinition> = {
  fm6: fm6Engine,
  va: vaEngine,
  acid: acidEngine,
  kit808: kit808Engine,
  kit909: kit909Engine,
  breaks: breaksEngine,
};

export const ENGINE_IDS = Object.keys(ENGINE_PACKS) as EngineId[];

export function isEngineId(value: unknown): value is EngineId {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(ENGINE_PACKS, value);
}

export function engineFor(id: unknown): EngineDefinition | null {
  return isEngineId(id) ? ENGINE_PACKS[id] : null;
}

export function defaultEnginePatch(id: EngineId): EnginePatch {
  const engine = ENGINE_PACKS[id];
  const first = engine.presets[0];
  return { presetId: first?.id ?? "init", params: resolveParams(engine.params, first?.params) };
}

export function resolvedEngineParams(id: EngineId, patch: EnginePatch | undefined): Record<string, number> {
  return resolveParams(ENGINE_PACKS[id].params, patch?.params);
}

const PRESET_ID = /^[a-z0-9-]{1,40}$/;
const PARAM_ID = /^[a-z0-9_]{1,24}$/;

/** Validates a stored patch: known parameter names only, every value in range. */
export function isEnginePatch(id: EngineId, value: unknown): value is EnginePatch {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const patch = value as Partial<EnginePatch>;
  if (typeof patch.presetId !== "string" || !PRESET_ID.test(patch.presetId)) return false;
  if (!patch.params || typeof patch.params !== "object" || Array.isArray(patch.params)) return false;
  const specs = new Map(ENGINE_PACKS[id].params.map(spec => [spec.id, spec]));
  const entries = Object.entries(patch.params);
  if (entries.length > specs.size) return false;
  return entries.every(([key, raw]) => {
    const spec = specs.get(key);
    return PARAM_ID.test(key) && !!spec && typeof raw === "number" && Number.isFinite(raw) && raw >= spec.min && raw <= spec.max;
  });
}

export const STEP_FLAG_ACCENT = 1;
export const STEP_FLAG_SLIDE = 2;

/** Controller numbers 1999 records into a lane's automation. */
export const RECORDABLE_CCS = [1, 7, 71, 74] as const;
export const CC_LABELS: Record<number, string> = { 1: "MOD", 7: "VOLUME", 71: "RESO", 74: "CUTOFF" };

const CC_PARAM: Record<EngineId, Partial<Record<number, string>>> = {
  fm6: { 74: "brightness", 71: "feedback", 1: "brightness" },
  va: { 74: "cutoff", 71: "resonance", 1: "lfo_pitch" },
  acid: { 74: "cutoff", 71: "resonance", 1: "envmod" },
  kit808: { 74: "tone", 71: "snappy", 1: "decay" },
  kit909: { 74: "tone", 71: "snappy", 1: "decay" },
  breaks: { 74: "tone", 71: "crush", 1: "gate" },
};

export function ccTargetParam(id: EngineId, cc: number): string | null {
  return CC_PARAM[id][cc] ?? null;
}

/** Scales a 0-127 controller value into the target parameter's range. */
export function ccToParamValue(id: EngineId, param: string, value: number): number | null {
  const spec = ENGINE_PACKS[id].params.find(candidate => candidate.id === param);
  if (!spec) return null;
  const raw = spec.min + (Math.max(0, Math.min(127, value)) / 127) * (spec.max - spec.min);
  const stepped = Math.round(raw / spec.step) * spec.step;
  return Math.max(spec.min, Math.min(spec.max, Number(stepped.toFixed(4))));
}

export type EngineLane = {
  machineId: string;
  steps: number[];
  stepNotes?: number[];
  stepFlags?: number[];
  stepGates?: number[];
  padPatterns?: number[][];
  breakSlicer?: { sliceSteps: number[] };
};

/**
 * Builds the note events one engine lane plays on a sequencer step.
 * `defaultNote` supplies the pitch for steps that have no recorded note.
 */
export function stepTriggers(
  lane: EngineLane,
  stepIndex: number,
  time: number,
  stepSeconds: number,
  defaultNote: (stepIndex: number) => number,
  normalizeVelocity: (value: number) => number,
): NoteTrigger[] {
  const engine = engineFor(lane.machineId);
  if (!engine) return [];
  if (engine.kind === "drums") {
    const voices = engine.voices ?? [];
    return (lane.padPatterns ?? []).flatMap((pattern, voiceIndex) => {
      const velocity = voiceIndex < voices.length ? normalizeVelocity(pattern[stepIndex]) : 0;
      return velocity ? [{ note: drumNoteForVoice(voices, voiceIndex), velocity, time, duration: stepSeconds }] : [];
    });
  }
  const velocity = normalizeVelocity(lane.steps[stepIndex]);
  if (!velocity) return [];
  if (engine.kind === "slicer") {
    const mapped = lane.breakSlicer?.sliceSteps?.[stepIndex];
    const slice = typeof mapped === "number" && mapped >= 0 ? mapped : stepIndex;
    return [{ note: BREAK_SLICE_BASE_NOTE + slice, velocity, time, duration: stepSeconds * (lane.stepGates?.[stepIndex] ?? 1) }];
  }
  const flags = lane.stepFlags?.[stepIndex] ?? 0;
  const recorded = lane.stepNotes?.[stepIndex];
  const note = typeof recorded === "number" && recorded >= 0 ? recorded : defaultNote(stepIndex);
  const nextIndex = (stepIndex + 1) % lane.steps.length;
  const slideIntoNext = (flags & STEP_FLAG_SLIDE) !== 0 && normalizeVelocity(lane.steps[nextIndex]) > 0;
  const gateSteps = lane.stepGates?.[stepIndex] ?? (engine.id === "acid" ? 0.5 : 1);
  // A slide holds the gate past the next step's start so the mono engine glides.
  const duration = slideIntoNext ? stepSeconds * 1.08 : stepSeconds * gateSteps;
  return [{ note, velocity, time, duration, accent: (flags & STEP_FLAG_ACCENT) !== 0, slide: slideIntoNext }];
}
