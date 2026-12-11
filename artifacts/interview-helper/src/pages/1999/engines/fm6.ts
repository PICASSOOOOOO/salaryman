import { resolveParams, WorkletEngineRuntime, ensureWorkletModule, type EngineDefinition, type EngineParamSpec, type EnginePreset } from "./types";

/**
 * 32 six-operator routings in the style of classic DX-era FM keyboards.
 * Operators are numbered 1-6; a modulator always has a higher number than the
 * operator it modulates, so the processor can render 6 → 1 in one pass.
 */
export type FmAlgorithm = { mods: [number, number][]; carriers: number[]; feedback: number };

const alg = (mods: [number, number][], carriers: number[], feedback: number): FmAlgorithm => ({ mods, carriers, feedback });

export const FM_ALGORITHMS: FmAlgorithm[] = [
  alg([[2, 1], [4, 3], [5, 4], [6, 5]], [1, 3], 6),
  alg([[2, 1], [4, 3], [5, 4], [6, 5]], [1, 3], 2),
  alg([[2, 1], [3, 2], [5, 4], [6, 5]], [1, 4], 6),
  alg([[2, 1], [3, 2], [5, 4], [6, 5]], [1, 4], 4),
  alg([[2, 1], [4, 3], [6, 5]], [1, 3, 5], 6),
  alg([[2, 1], [4, 3], [6, 5]], [1, 3, 5], 5),
  alg([[2, 1], [4, 3], [5, 3], [6, 5]], [1, 3], 6),
  alg([[2, 1], [4, 3], [5, 3], [6, 5]], [1, 3], 4),
  alg([[2, 1], [4, 3], [5, 3], [6, 5]], [1, 3], 2),
  alg([[2, 1], [3, 2], [5, 4], [6, 4]], [1, 4], 3),
  alg([[2, 1], [3, 2], [5, 4], [6, 4]], [1, 4], 6),
  alg([[2, 1], [4, 3], [5, 3], [6, 3]], [1, 3], 2),
  alg([[2, 1], [4, 3], [5, 3], [6, 3]], [1, 3], 6),
  alg([[2, 1], [4, 3], [5, 4], [6, 4]], [1, 3], 6),
  alg([[2, 1], [4, 3], [5, 4], [6, 4]], [1, 3], 2),
  alg([[2, 1], [3, 1], [4, 3], [5, 1], [6, 5]], [1], 6),
  alg([[2, 1], [3, 1], [4, 3], [5, 1], [6, 5]], [1], 2),
  alg([[2, 1], [3, 1], [4, 1], [5, 4], [6, 5]], [1], 3),
  alg([[2, 1], [3, 2], [6, 4], [6, 5]], [1, 4, 5], 6),
  alg([[3, 1], [3, 2], [5, 4], [6, 4]], [1, 2, 4], 3),
  alg([[3, 1], [3, 2], [6, 4], [6, 5]], [1, 2, 4, 5], 3),
  alg([[2, 1], [6, 3], [6, 4], [6, 5]], [1, 3, 4, 5], 6),
  alg([[3, 2], [6, 4], [6, 5]], [1, 2, 4, 5], 6),
  alg([[6, 3], [6, 4], [6, 5]], [1, 2, 3, 4, 5], 6),
  alg([[6, 4], [6, 5]], [1, 2, 3, 4, 5], 6),
  alg([[3, 2], [5, 4], [6, 4]], [1, 2, 4], 6),
  alg([[3, 2], [5, 4], [6, 4]], [1, 2, 4], 3),
  alg([[2, 1], [4, 3], [5, 4]], [1, 3, 6], 5),
  alg([[4, 3], [6, 5]], [1, 2, 3, 5], 6),
  alg([[4, 3], [5, 4]], [1, 2, 3, 6], 5),
  alg([[6, 5]], [1, 2, 3, 4, 5], 6),
  alg([], [1, 2, 3, 4, 5, 6], 6),
];

const OP_PARAMS = (op: number): EngineParamSpec[] => [
  { id: `op${op}_ratio`, label: "RATIO", min: 0.5, max: 16, step: 0.5, default: op === 1 ? 1 : 1, group: `OP${op}` },
  { id: `op${op}_detune`, label: "DETUNE", min: -7, max: 7, step: 1, default: 0, group: `OP${op}` },
  { id: `op${op}_level`, label: "LEVEL", min: 0, max: 99, step: 1, default: op === 1 ? 99 : 0, group: `OP${op}` },
  { id: `op${op}_attack`, label: "ATK MS", min: 0, max: 4000, step: 1, default: 2, group: `OP${op}` },
  { id: `op${op}_decay`, label: "DEC MS", min: 5, max: 8000, step: 1, default: 600, group: `OP${op}` },
  { id: `op${op}_sustain`, label: "SUS", min: 0, max: 99, step: 1, default: 70, group: `OP${op}` },
  { id: `op${op}_release`, label: "REL MS", min: 5, max: 8000, step: 1, default: 300, group: `OP${op}` },
  { id: `op${op}_vel`, label: "VEL", min: 0, max: 7, step: 1, default: 3, group: `OP${op}` },
];

const FM_PARAMS: EngineParamSpec[] = [
  { id: "algorithm", label: "ALGORITHM", min: 1, max: 32, step: 1, default: 5, group: "GLOBAL" },
  { id: "feedback", label: "FEEDBACK", min: 0, max: 7, step: 1, default: 0, group: "GLOBAL" },
  { id: "transpose", label: "TRANSPOSE", min: -24, max: 24, step: 1, default: 0, group: "GLOBAL" },
  { id: "brightness", label: "BRIGHT", min: 0, max: 100, step: 1, default: 100, group: "GLOBAL" },
  { id: "level", label: "LEVEL", min: 0, max: 100, step: 1, default: 80, group: "GLOBAL" },
  ...[1, 2, 3, 4, 5, 6].flatMap(OP_PARAMS),
];

type OpShape = Partial<{ ratio: number; detune: number; level: number; attack: number; decay: number; sustain: number; release: number; vel: number }>;

function fmPreset(id: string, name: string, global: Record<string, number>, ops: OpShape[]): EnginePreset {
  const params: Record<string, number> = { ...global };
  ops.forEach((shape, index) => {
    const op = index + 1;
    for (const [key, value] of Object.entries(shape)) params[`op${op}_${key}`] = value as number;
  });
  return { id, name, params: resolveParams(FM_PARAMS, params) };
}

export const FM_PRESETS: EnginePreset[] = [
  fmPreset("tine-keys", "Tine Keys", { algorithm: 5, feedback: 6 }, [
    { ratio: 1, level: 99, attack: 1, decay: 1800, sustain: 40, release: 420 },
    { ratio: 14, level: 58, attack: 1, decay: 260, sustain: 0, release: 200, vel: 6 },
    { ratio: 1, level: 99, attack: 1, decay: 2200, sustain: 30, release: 460, detune: 3 },
    { ratio: 1, level: 70, attack: 1, decay: 900, sustain: 20, release: 300, vel: 5 },
    { ratio: 1, level: 80, attack: 1, decay: 2600, sustain: 20, release: 460, detune: -3 },
    { ratio: 1, level: 60, attack: 1, decay: 1200, sustain: 10, release: 300 },
  ]),
  fmPreset("glass-bell", "Glass Bell", { algorithm: 5, feedback: 2 }, [
    { ratio: 1, level: 99, attack: 1, decay: 4200, sustain: 0, release: 2200 },
    { ratio: 3.5, level: 74, attack: 1, decay: 3000, sustain: 0, release: 1800 },
    { ratio: 2, level: 88, attack: 1, decay: 3600, sustain: 0, release: 2000 },
    { ratio: 7, level: 66, attack: 1, decay: 1600, sustain: 0, release: 1200 },
    { ratio: 4, level: 70, attack: 1, decay: 2400, sustain: 0, release: 1600 },
    { ratio: 11, level: 50, attack: 1, decay: 900, sustain: 0, release: 900 },
  ]),
  fmPreset("pluck-bass", "Pluck Bass", { algorithm: 1, feedback: 5, transpose: -12 }, [
    { ratio: 1, level: 99, attack: 1, decay: 700, sustain: 50, release: 120 },
    { ratio: 1, level: 82, attack: 1, decay: 220, sustain: 10, release: 100, vel: 5 },
    { ratio: 0.5, level: 90, attack: 1, decay: 900, sustain: 60, release: 120 },
    { ratio: 1, level: 64, attack: 1, decay: 300, sustain: 0, release: 100 },
    { ratio: 3, level: 50, attack: 1, decay: 150, sustain: 0, release: 80 },
    { ratio: 1, level: 60, attack: 1, decay: 120, sustain: 0, release: 80 },
  ]),
  fmPreset("brass-stab", "Brass Stab", { algorithm: 22, feedback: 7 }, [
    { ratio: 1, level: 99, attack: 40, decay: 500, sustain: 80, release: 200 },
    { ratio: 1, level: 78, attack: 60, decay: 400, sustain: 60, release: 200 },
    { ratio: 1, level: 96, attack: 45, decay: 500, sustain: 80, release: 220, detune: 2 },
    { ratio: 1, level: 94, attack: 50, decay: 500, sustain: 80, release: 220, detune: -2 },
    { ratio: 1, level: 92, attack: 55, decay: 500, sustain: 80, release: 220, detune: 1 },
    { ratio: 1, level: 76, attack: 70, decay: 300, sustain: 65, release: 200 },
  ]),
  fmPreset("drawbar", "Drawbar", { algorithm: 32, feedback: 4 }, [
    { ratio: 0.5, level: 90, attack: 1, decay: 100, sustain: 99, release: 40, vel: 0 },
    { ratio: 1, level: 96, attack: 1, decay: 100, sustain: 99, release: 40, vel: 0 },
    { ratio: 1.5, level: 82, attack: 1, decay: 100, sustain: 99, release: 40, vel: 0 },
    { ratio: 2, level: 86, attack: 1, decay: 100, sustain: 99, release: 40, vel: 0 },
    { ratio: 4, level: 76, attack: 1, decay: 100, sustain: 99, release: 40, vel: 0 },
    { ratio: 3, level: 72, attack: 1, decay: 60, sustain: 0, release: 40, vel: 0 },
  ]),
  fmPreset("wood-mallet", "Wood Mallet", { algorithm: 7, feedback: 0 }, [
    { ratio: 1, level: 99, attack: 1, decay: 600, sustain: 0, release: 300 },
    { ratio: 3, level: 72, attack: 1, decay: 90, sustain: 0, release: 80, vel: 6 },
    { ratio: 4, level: 84, attack: 1, decay: 300, sustain: 0, release: 200 },
    { ratio: 10, level: 56, attack: 1, decay: 60, sustain: 0, release: 60 },
    { ratio: 1, level: 50, attack: 1, decay: 120, sustain: 0, release: 80 },
    { ratio: 1, level: 0 },
  ]),
  fmPreset("digi-lead", "Digi Lead", { algorithm: 2, feedback: 7 }, [
    { ratio: 1, level: 99, attack: 5, decay: 900, sustain: 85, release: 180 },
    { ratio: 2, level: 80, attack: 5, decay: 600, sustain: 70, release: 180 },
    { ratio: 1, level: 88, attack: 5, decay: 900, sustain: 85, release: 200, detune: 4 },
    { ratio: 3, level: 66, attack: 5, decay: 600, sustain: 50, release: 160 },
    { ratio: 1, level: 60, attack: 5, decay: 600, sustain: 50, release: 160 },
    { ratio: 1, level: 40 },
  ]),
  fmPreset("ice-pad", "Ice Pad", { algorithm: 31, feedback: 3 }, [
    { ratio: 1, level: 92, attack: 900, decay: 3000, sustain: 80, release: 2400, vel: 1 },
    { ratio: 2, level: 80, attack: 1200, decay: 3000, sustain: 70, release: 2400, detune: 5, vel: 1 },
    { ratio: 1, level: 88, attack: 1100, decay: 3000, sustain: 80, release: 2600, detune: -5, vel: 1 },
    { ratio: 4, level: 70, attack: 1500, decay: 3000, sustain: 60, release: 2600, vel: 1 },
    { ratio: 1, level: 84, attack: 1000, decay: 3000, sustain: 80, release: 2400, detune: 2, vel: 1 },
    { ratio: 3, level: 66, attack: 2000, decay: 3000, sustain: 50, release: 2000, vel: 1 },
  ]),
];

export const fm6Engine: EngineDefinition = {
  id: "fm6",
  name: "FM6",
  descriptor: "6-op FM · 32 algorithms",
  kind: "melodic",
  baseNote: 60,
  params: FM_PARAMS,
  presets: FM_PRESETS,
  async create({ context, output, patch }) {
    await ensureWorkletModule(context, "1999-fm6-processor.js");
    return new WorkletEngineRuntime("fm6", context, output, "salaryman-1999-fm6", resolveParams(FM_PARAMS, patch.params), {
      algorithms: FM_ALGORITHMS,
    });
  },
};
