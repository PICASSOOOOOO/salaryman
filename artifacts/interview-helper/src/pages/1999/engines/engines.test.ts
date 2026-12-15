import { describe, expect, it } from "vitest";
import {
  ENGINE_IDS,
  ENGINE_PACKS,
  STEP_FLAG_ACCENT,
  STEP_FLAG_SLIDE,
  ccTargetParam,
  ccToParamValue,
  defaultEnginePatch,
  isEnginePatch,
  stepTriggers,
} from "./index";
import { FM_ALGORITHMS } from "./fm6";
import { drumNoteForVoice, drumVoiceForNote, KIT808_VOICES, KIT909_VOICES } from "./drums";
import { BREAK_SLICE_BASE_NOTE, generateSlicePattern } from "./breaks";

const velocity = (value: number) => (value > 0 ? value : 0);

describe("engine packs", () => {
  it("ships six original engines with valid presets", () => {
    expect(ENGINE_IDS.sort()).toEqual(["acid", "breaks", "fm6", "kit808", "kit909", "va"]);
    for (const id of ENGINE_IDS) {
      const engine = ENGINE_PACKS[id];
      expect(engine.presets.length).toBeGreaterThanOrEqual(5);
      expect(new Set(engine.presets.map(preset => preset.id)).size).toBe(engine.presets.length);
      for (const preset of engine.presets) {
        expect(isEnginePatch(id, { presetId: preset.id, params: preset.params })).toBe(true);
      }
      expect(isEnginePatch(id, defaultEnginePatch(id))).toBe(true);
      expect(engine.params.length).toBeLessThanOrEqual(96);
    }
  });

  it("rejects stored patches with unknown or out-of-range parameters", () => {
    expect(isEnginePatch("acid", { presetId: "custom", params: { cutoff: 101 } })).toBe(false);
    expect(isEnginePatch("acid", { presetId: "custom", params: { nonsense: 1 } })).toBe(false);
    expect(isEnginePatch("acid", { presetId: "Bad Id!", params: {} })).toBe(false);
    expect(isEnginePatch("acid", { presetId: "custom", params: { cutoff: 50 } })).toBe(true);
  });

  it("defines 32 six-operator algorithms that render in one 6→1 pass", () => {
    expect(FM_ALGORITHMS).toHaveLength(32);
    FM_ALGORITHMS.forEach(algorithm => {
      expect(algorithm.carriers.length).toBeGreaterThan(0);
      expect(algorithm.feedback).toBeGreaterThanOrEqual(1);
      expect(algorithm.feedback).toBeLessThanOrEqual(6);
      algorithm.mods.forEach(([source, target]) => {
        expect(source).toBeGreaterThan(target);
        expect(algorithm.carriers).not.toContain(source);
      });
      // Every operator is either a carrier or modulates something.
      for (let op = 1; op <= 6; op += 1) {
        const used = algorithm.carriers.includes(op) || algorithm.mods.some(([source]) => source === op);
        expect(used).toBe(true);
      }
    });
    expect(FM_ALGORITHMS[31].carriers).toEqual([1, 2, 3, 4, 5, 6]);
    expect(FM_ALGORITHMS[0].carriers).toEqual([1, 3]);
  });

  it("maps controller numbers into each engine's parameter range", () => {
    expect(ccTargetParam("acid", 74)).toBe("cutoff");
    expect(ccToParamValue("acid", "cutoff", 0)).toBe(0);
    expect(ccToParamValue("acid", "cutoff", 127)).toBe(100);
    expect(ccToParamValue("acid", "decay", 127)).toBe(2500);
    expect(ccTargetParam("kit909", 74)).toBe("tone");
    expect(ccTargetParam("va", 7)).toBeNull();
  });
});

describe("step triggers", () => {
  it("plays acid steps with accent, gate and a slide that overlaps the next note", () => {
    const lane = {
      machineId: "acid",
      steps: [120, 100, ...Array(14).fill(0)],
      stepNotes: [40, 43, ...Array(14).fill(-1)],
      stepFlags: [STEP_FLAG_ACCENT | STEP_FLAG_SLIDE, 0, ...Array(14).fill(0)],
    };
    const [first] = stepTriggers(lane, 0, 1, 0.1, () => 36, velocity);
    expect(first).toMatchObject({ note: 40, velocity: 120, time: 1, accent: true, slide: true });
    expect(first.duration).toBeGreaterThan(0.1);
    const [second] = stepTriggers(lane, 1, 1.1, 0.1, () => 36, velocity);
    expect(second).toMatchObject({ note: 43, accent: false, slide: false });
    expect(second.duration).toBeCloseTo(0.05);
    expect(stepTriggers(lane, 2, 1.2, 0.1, () => 36, velocity)).toEqual([]);
  });

  it("falls back to the lane's scale note when a step has no recorded pitch", () => {
    const lane = { machineId: "fm6", steps: [100, ...Array(15).fill(0)] };
    expect(stepTriggers(lane, 0, 0, 0.1, step => 60 + step, velocity)[0].note).toBe(60);
  });

  it("plays one GM drum note per active kit voice", () => {
    const padPatterns = Array.from({ length: 16 }, () => Array(16).fill(0));
    padPatterns[0][0] = 127;
    padPatterns[8][0] = 90;
    const events = stepTriggers({ machineId: "kit808", steps: Array(16).fill(0), padPatterns }, 0, 0, 0.1, () => 0, velocity);
    expect(events.map(event => event.note)).toEqual([36, 42]);
  });

  it("plays the mapped slice on break steps", () => {
    const lane = { machineId: "breaks", steps: [100, ...Array(15).fill(0)], breakSlicer: { sliceSteps: [5, ...Array(15).fill(0)] } };
    expect(stepTriggers(lane, 0, 0, 0.1, () => 0, velocity)[0].note).toBe(BREAK_SLICE_BASE_NOTE + 5);
  });
});

describe("drum mapping", () => {
  it("routes General MIDI drum notes, aliases and pad mappings to kit voices", () => {
    expect(KIT808_VOICES[drumVoiceForNote(KIT808_VOICES, 36)]).toBe("BD");
    expect(KIT808_VOICES[drumVoiceForNote(KIT808_VOICES, 40)]).toBe("SD");
    expect(KIT808_VOICES[drumVoiceForNote(KIT808_VOICES, 44)]).toBe("CH");
    expect(KIT909_VOICES[drumVoiceForNote(KIT909_VOICES, 49)]).toBe("CR");
    expect(KIT909_VOICES[drumVoiceForNote(KIT909_VOICES, 51)]).toBe("RD");
    expect(drumVoiceForNote(KIT808_VOICES, 100, [100])).toBe(0);
    expect(drumVoiceForNote(KIT808_VOICES, 100)).toBe(-1);
    KIT909_VOICES.forEach((_, index) => {
      expect(drumVoiceForNote(KIT909_VOICES, drumNoteForVoice(KIT909_VOICES, index))).toBe(index);
    });
  });
});

describe("break patterns", () => {
  it("keeps every generated slice inside the slice count", () => {
    for (const name of ["straight", "reverse", "half", "stutter", "shuffle"] as const) {
      for (const slices of [8, 16]) {
        const pattern = generateSlicePattern(name, slices, 42);
        expect(pattern).toHaveLength(16);
        expect(pattern.every(slice => Number.isInteger(slice) && slice >= 0 && slice < slices)).toBe(true);
      }
    }
    expect(generateSlicePattern("straight", 16)).toEqual(Array.from({ length: 16 }, (_, i) => i));
    expect(generateSlicePattern("reverse", 16)[0]).toBe(15);
  });
});
