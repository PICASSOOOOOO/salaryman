import { RECORDABLE_CCS, STEP_FLAG_ACCENT, STEP_FLAG_SLIDE } from "./engines";

export type MidiEvent =
  | { type: "noteon"; channel: number; note: number; velocity: number }
  | { type: "noteoff"; channel: number; note: number }
  | { type: "cc"; channel: number; cc: number; value: number }
  | { type: "bend"; channel: number; semitones: number };

/** Parses one channel-voice message; returns null for anything 1999 ignores. */
export function parseMidiMessage(data: ArrayLike<number>, bendRange = 2): MidiEvent | null {
  const status = data[0];
  if (!Number.isInteger(status) || status < 0x80 || status > 0xef) return null;
  const kind = status & 0xf0;
  const channel = status & 0x0f;
  const a = data[1];
  const b = data[2];
  if (!Number.isInteger(a) || a < 0 || a > 127) return null;
  if (kind === 0x90 || kind === 0x80) {
    if (!Number.isInteger(b) || b < 0 || b > 127) return null;
    return kind === 0x90 && b > 0 ? { type: "noteon", channel, note: a, velocity: b } : { type: "noteoff", channel, note: a };
  }
  if (kind === 0xb0) {
    if (!Number.isInteger(b) || b < 0 || b > 127) return null;
    return { type: "cc", channel, cc: a, value: b };
  }
  if (kind === 0xe0) {
    if (!Number.isInteger(b) || b < 0 || b > 127) return null;
    const raw = (b << 7) | a;
    return { type: "bend", channel, semitones: ((raw - 8192) / 8192) * bendRange };
  }
  return null;
}

/**
 * Converts "now" into the nearest sequencer step. The scheduler has already
 * queued `nextStepIndex` to start at `nextStepTime`; anything played before
 * that belongs to the steps behind it.
 */
export function quantizeToStep(now: number, nextStepTime: number, nextStepIndex: number, stepSeconds: number, steps = 16): number {
  if (!(stepSeconds > 0)) return 0;
  const position = nextStepIndex - (nextStepTime - now) / stepSeconds;
  return ((Math.round(position) % steps) + steps) % steps;
}

export type AutomationLane = { cc: number; values: number[] };

export type RecordableLane = {
  steps: number[];
  stepNotes?: number[];
  stepFlags?: number[];
  stepGates?: number[];
  padPatterns?: number[][];
  automation?: AutomationLane[];
};

const STEPS = 16;
const filled = (value: number) => Array<number>(STEPS).fill(value);

/** Records a pitched note: velocity, pitch and accent go on the step. */
export function recordMelodicNote<T extends RecordableLane>(lane: T, step: number, note: number, velocity: number, accentThreshold = 110): T {
  const steps = [...lane.steps];
  const stepNotes = [...(lane.stepNotes ?? filled(-1))];
  const stepFlags = [...(lane.stepFlags ?? filled(0))];
  steps[step] = Math.max(1, Math.min(127, velocity));
  stepNotes[step] = note;
  stepFlags[step] = velocity >= accentThreshold ? STEP_FLAG_ACCENT : 0;
  const stepGates = lane.stepGates ? [...lane.stepGates] : undefined;
  if (stepGates) stepGates[step] = 1;
  return { ...lane, steps, stepNotes, stepFlags, ...(stepGates ? { stepGates } : {}) };
}

/** Records a hit on a pad/voice row (samplers, drum kits). */
export function recordPadHit<T extends RecordableLane>(lane: T, padIndex: number, step: number, velocity: number): T {
  if (padIndex < 0 || padIndex >= 16) return lane;
  const patterns = (lane.padPatterns ?? Array.from({ length: 16 }, () => filled(0))).map(pattern => [...pattern]);
  patterns[padIndex][step] = Math.max(1, Math.min(127, velocity));
  return { ...lane, padPatterns: patterns };
}

/** Stores how long a recorded note was held, in steps (quarter-step resolution). */
export function recordGate<T extends RecordableLane>(lane: T, step: number, lengthSteps: number): T {
  const gate = Math.max(0.25, Math.min(16, Math.round(lengthSteps * 4) / 4));
  const stepGates = [...(lane.stepGates ?? filled(1))];
  stepGates[step] = gate;
  return { ...lane, stepGates };
}

/** Marks a step as sliding into the next note (legato playing). */
export function markSlide<T extends RecordableLane>(lane: T, step: number): T {
  const stepFlags = [...(lane.stepFlags ?? filled(0))];
  stepFlags[step] |= STEP_FLAG_SLIDE;
  return { ...lane, stepFlags };
}

export function isRecordableCc(cc: number): boolean {
  return (RECORDABLE_CCS as readonly number[]).includes(cc);
}

/** Writes a controller value into the lane's automation for one step. */
export function recordCc<T extends RecordableLane>(lane: T, step: number, cc: number, value: number): T {
  if (!isRecordableCc(cc)) return lane;
  const automation = (lane.automation ?? []).map(entry => ({ cc: entry.cc, values: [...entry.values] }));
  let entry = automation.find(candidate => candidate.cc === cc);
  if (!entry) {
    entry = { cc, values: filled(-1) };
    automation.push(entry);
  }
  entry.values[step] = Math.max(0, Math.min(127, Math.round(value)));
  return { ...lane, automation };
}

export function clearAutomation<T extends RecordableLane>(lane: T): T {
  const { automation: _removed, ...rest } = lane;
  return rest as T;
}
