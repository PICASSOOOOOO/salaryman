import { engineFor, resolvedEngineParams, type EngineId, type EnginePatch, type EngineRuntime } from "./index";
import type { BreakRuntime } from "./breaks";

export type HostTrack = {
  id: string;
  machineId: string;
  muted: boolean;
  volume: number;
  engine?: EnginePatch;
  breakSlicer?: { audioTrackId: number | null; bars: number; slices: number };
};

type Entry = {
  engineId: EngineId;
  runtime: EngineRuntime;
  channel: GainNode;
  master: AudioNode;
  patchKey: string;
  overrides: Record<string, number>;
};

/**
 * Owns the live engine instance for each 1999 lane. Every lane gets a channel
 * strip (level + mute) that feeds the master bus, so sequenced notes and live
 * MIDI input share the same mixer path.
 */
export class EngineHost {
  private entries = new Map<string, Entry>();
  private pending = new Map<string, Promise<EngineRuntime | null>>();

  constructor(readonly context: AudioContext) {}

  get(trackId: string): EngineRuntime | null {
    return this.entries.get(trackId)?.runtime ?? null;
  }

  async ensure(
    track: HostTrack,
    master: AudioNode,
    extras: { buffer?: AudioBuffer | null; bpm: number; beatsPerBar: number },
  ): Promise<EngineRuntime | null> {
    const engine = engineFor(track.machineId);
    if (!engine) {
      this.remove(track.id);
      return null;
    }
    const existing = this.entries.get(track.id);
    if (existing && existing.engineId === engine.id) {
      if (existing.master !== master) {
        existing.channel.disconnect();
        existing.channel.connect(master);
        existing.master = master;
      }
      if (engine.kind === "slicer") {
        const runtime = existing.runtime as BreakRuntime;
        runtime.setSource(extras.buffer ?? null, track.breakSlicer?.bars ?? 1, track.breakSlicer?.slices ?? 16);
        runtime.setTempo(extras.bpm, extras.beatsPerBar);
      }
      return existing.runtime;
    }
    const inFlight = this.pending.get(track.id);
    if (inFlight) return inFlight;
    const created = (async () => {
      this.remove(track.id);
      const channel = this.context.createGain();
      channel.gain.value = track.muted ? 0 : track.volume / 100;
      channel.connect(master);
      try {
        const runtime = await engine.create({
          context: this.context,
          output: channel,
          patch: track.engine ?? { presetId: "init", params: {} },
          buffer: extras.buffer ?? null,
          bars: track.breakSlicer?.bars,
          slices: track.breakSlicer?.slices,
          bpm: extras.bpm,
          beatsPerBar: extras.beatsPerBar,
        });
        this.entries.set(track.id, {
          engineId: engine.id,
          runtime,
          channel,
          master,
          patchKey: JSON.stringify(track.engine ?? null),
          overrides: {},
        });
        return runtime;
      } catch (error) {
        channel.disconnect();
        throw error;
      } finally {
        this.pending.delete(track.id);
      }
    })();
    this.pending.set(track.id, created);
    return created;
  }

  /** Applies mixer and patch changes; drops runtimes for removed or switched lanes. */
  sync(tracks: HostTrack[], bpm: number, beatsPerBar: number) {
    const now = this.context.currentTime;
    const ids = new Set(tracks.map(track => track.id));
    for (const id of [...this.entries.keys()]) if (!ids.has(id)) this.remove(id);
    for (const track of tracks) {
      const entry = this.entries.get(track.id);
      if (!entry) continue;
      if (engineFor(track.machineId)?.id !== entry.engineId) {
        this.remove(track.id);
        continue;
      }
      entry.channel.gain.setTargetAtTime(track.muted ? 0 : track.volume / 100, now, 0.015);
      const patchKey = JSON.stringify(track.engine ?? null);
      if (patchKey !== entry.patchKey) {
        entry.patchKey = patchKey;
        entry.overrides = {};
        entry.runtime.setParams(resolvedEngineParams(entry.engineId, track.engine));
      }
      if (entry.engineId === "breaks") (entry.runtime as BreakRuntime).setTempo(bpm, beatsPerBar);
    }
  }

  /** Temporarily moves one parameter (live CC or recorded automation). */
  override(track: HostTrack, param: string, value: number) {
    const entry = this.entries.get(track.id);
    if (!entry) return;
    if (entry.overrides[param] === value) return;
    entry.overrides = { ...entry.overrides, [param]: value };
    entry.runtime.setParams({ ...resolvedEngineParams(entry.engineId, track.engine), ...entry.overrides });
  }

  /** Moves a lane's channel level at a scheduled time (recorded CC7). */
  setLevel(trackId: string, level: number, time: number) {
    this.entries.get(trackId)?.channel.gain.setValueAtTime(Math.max(0, Math.min(1, level)), time);
  }

  clearOverrides(tracks: HostTrack[]) {
    for (const track of tracks) {
      const entry = this.entries.get(track.id);
      if (!entry || !Object.keys(entry.overrides).length) continue;
      entry.overrides = {};
      entry.runtime.setParams(resolvedEngineParams(entry.engineId, track.engine));
    }
  }

  allNotesOff() {
    const now = this.context.currentTime;
    this.entries.forEach(entry => entry.runtime.allNotesOff(now));
  }

  remove(trackId: string) {
    const entry = this.entries.get(trackId);
    if (!entry) return;
    entry.runtime.dispose();
    entry.channel.disconnect();
    this.entries.delete(trackId);
  }

  dispose() {
    for (const id of [...this.entries.keys()]) this.remove(id);
  }
}
