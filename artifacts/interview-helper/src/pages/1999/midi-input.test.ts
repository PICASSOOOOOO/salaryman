import { describe, expect, it } from "vitest";
import { STEP_FLAG_ACCENT, STEP_FLAG_SLIDE } from "./engines";
import { markSlide, parseMidiMessage, quantizeToStep, recordCc, recordGate, recordMelodicNote, recordPadHit } from "./midi-input";

const lane = () => ({ steps: Array(16).fill(0) as number[] });

describe("parseMidiMessage", () => {
  it("reads notes on any channel and treats velocity 0 as note off", () => {
    expect(parseMidiMessage([0x93, 60, 100])).toEqual({ type: "noteon", channel: 3, note: 60, velocity: 100 });
    expect(parseMidiMessage([0x90, 60, 0])).toEqual({ type: "noteoff", channel: 0, note: 60 });
    expect(parseMidiMessage([0x8f, 61, 64])).toEqual({ type: "noteoff", channel: 15, note: 61 });
  });

  it("reads control change and pitch bend", () => {
    expect(parseMidiMessage([0xb0, 74, 127])).toEqual({ type: "cc", channel: 0, cc: 74, value: 127 });
    expect(parseMidiMessage([0xe0, 0, 64])).toMatchObject({ type: "bend", semitones: 0 });
    expect((parseMidiMessage([0xe0, 127, 127]) as { semitones: number }).semitones).toBeCloseTo(2, 2);
    expect((parseMidiMessage([0xe0, 0, 0]) as { semitones: number }).semitones).toBe(-2);
  });

  it("ignores system, aftertouch and malformed messages", () => {
    expect(parseMidiMessage([0xf8])).toBeNull();
    expect(parseMidiMessage([0xd0, 40])).toBeNull();
    expect(parseMidiMessage([0x90, 200, 10])).toBeNull();
    expect(parseMidiMessage([0x90, 60])).toBeNull();
  });
});

describe("quantizeToStep", () => {
  it("rounds to the nearest audible step and wraps the loop", () => {
    // Step 4 is queued for t=1.0 with 0.1 s steps.
    expect(quantizeToStep(1.0, 1.0, 4, 0.1)).toBe(4);
    expect(quantizeToStep(0.93, 1.0, 4, 0.1)).toBe(3);
    expect(quantizeToStep(0.96, 1.0, 4, 0.1)).toBe(4);
    expect(quantizeToStep(0.98, 1.0, 0, 0.1)).toBe(0);
    expect(quantizeToStep(0.92, 1.0, 0, 0.1)).toBe(15);
  });
});

describe("recording", () => {
  it("records pitch, velocity and accent on a melodic step", () => {
    const recorded = recordMelodicNote(lane(), 2, 45, 120);
    expect(recorded.steps[2]).toBe(120);
    expect(recorded.stepNotes?.[2]).toBe(45);
    expect(recorded.stepNotes?.[0]).toBe(-1);
    expect(recorded.stepFlags?.[2]).toBe(STEP_FLAG_ACCENT);
    expect(recordMelodicNote(lane(), 2, 45, 90).stepFlags?.[2]).toBe(0);
  });

  it("records gates at quarter-step resolution and legato slides", () => {
    let recorded = recordMelodicNote(lane(), 0, 40, 100);
    recorded = recordGate(recorded, 0, 2.6);
    expect(recorded.stepGates?.[0]).toBe(2.5);
    expect(recordGate(recorded, 1, 0.01).stepGates?.[1]).toBe(0.25);
    recorded = markSlide(recorded, 0);
    expect((recorded.stepFlags?.[0] ?? 0) & STEP_FLAG_SLIDE).toBe(STEP_FLAG_SLIDE);
  });

  it("records pad hits without touching other pads", () => {
    const recorded = recordPadHit(lane(), 3, 7, 99);
    expect(recorded.padPatterns?.[3][7]).toBe(99);
    expect(recorded.padPatterns?.flat().filter(Boolean)).toHaveLength(1);
    expect(recordPadHit(lane(), 16, 0, 99)).toEqual(lane());
  });

  it("records only the supported controllers", () => {
    const recorded = recordCc(recordCc(lane(), 4, 74, 90), 5, 74, 30);
    expect(recorded.automation).toEqual([{ cc: 74, values: [-1, -1, -1, -1, 90, 30, ...Array(10).fill(-1)] }]);
    expect(recordCc(lane(), 0, 64, 127).automation).toBeUndefined();
  });
});
