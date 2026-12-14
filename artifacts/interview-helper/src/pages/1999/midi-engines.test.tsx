// @vitest-environment jsdom
//
// MIDI instrument input and the original engine packs, end to end through the
// 1999 page: pick a device and input lane, play notes and CC through the
// lane's channel strip, record them to the sequencer, and save the result.
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

(globalThis as any).IS_REACT_ACT_ENVIRONMENT = true;

const h = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  auth: { isAuthenticated: true, isLoading: false },
  music: { tracks: [] as any[], refresh: vi.fn(), previewTrack: vi.fn() },
}));

vi.mock("@/lib/api-client", () => ({ apiFetch: h.apiFetch }));
vi.mock("@/hooks/use-auth", () => ({ useAuth: () => h.auth }));
vi.mock("@/contexts/MusicPlayerContext", () => ({ useMusicPlayer: () => h.music }));
vi.mock("@/components/Fm1EmulatorPanel", () => ({ default: () => null }));
vi.mock("@/components/MinimoogEmulatorPanel", () => ({ default: () => null }));

import Salaryman1999 from "./index";

const lane = (id: string, name: string, machineId: string, extra: Record<string, unknown> = {}) => ({
  id, name, kind: "instrument", machineId, steps: Array(16).fill(0), audioTrackId: null, muted: false, volume: 70,
  soundState: { tone: 60, decayMs: 300 }, ...extra,
});

const savedProject = {
  schemaVersion: 1,
  name: "Engine check",
  bpm: 120,
  emulatorState: { firmwareIds: {}, patchSaves: {} },
  tracks: [lane("trk-acid", "Bass", "acid"), lane("trk-kit", "Drums", "kit808"), lane("trk-op", "Keys", "op1")],
};

let currentProject = JSON.stringify(savedProject);
let root: Root;
let container: HTMLDivElement;
const workletNodes: any[] = [];
const createdNodes: { kind: string; node: any }[] = [];

function fakeParam() {
  const param: any = { value: 0 };
  for (const method of ["setValueAtTime", "setTargetAtTime", "linearRampToValueAtTime", "exponentialRampToValueAtTime", "cancelScheduledValues"]) {
    param[method] = vi.fn((value: number) => { param.value = value; return param; });
  }
  return param;
}

function fakeNode(kind: string) {
  const params = new Map<string, any>();
  const node: any = new Proxy({}, {
    get(target: any, prop: string) {
      if (prop in target) return target[prop];
      if (prop === "connect") return (target.connect = vi.fn((destination: unknown) => destination));
      if (["disconnect", "start", "stop", "addEventListener"].includes(prop)) return (target[prop] = vi.fn());
      if (prop === "then") return undefined;
      if (!params.has(prop)) params.set(prop, fakeParam());
      return params.get(prop);
    },
    set(target: any, prop: string, value: unknown) { target[prop] = value; return true; },
  });
  createdNodes.push({ kind, node });
  return node;
}

class FakeAudioWorkletNode {
  readonly port = { postMessage: vi.fn() };
  readonly connect = vi.fn();
  readonly disconnect = vi.fn();
  constructor(readonly context: any, readonly processorName: string, readonly options: any) {
    workletNodes.push(this);
  }
}

class FakeAudioContext {
  currentTime = 0;
  sampleRate = 48000;
  baseLatency = 0;
  destination = { channelCount: 2 };
  audioWorklet = { addModule: vi.fn(async () => undefined) };
  async resume() {}
  async close() {}
  async decodeAudioData() { return { duration: 2 } as AudioBuffer; }
  createBuffer(channels: number, length: number, sampleRate: number) {
    return { numberOfChannels: channels, length, sampleRate, duration: length / sampleRate, getChannelData: () => new Float32Array(length) };
  }
  createGain() { return fakeNode("gain"); }
  createOscillator() { return fakeNode("oscillator"); }
  createBiquadFilter() { return fakeNode("filter"); }
  createBufferSource() { return fakeNode("source"); }
  createConstantSource() { return fakeNode("constant"); }
  createWaveShaper() { return fakeNode("shaper"); }
  createDelay() { return fakeNode("delay"); }
}

const input: any = { id: "keys-1", name: "Keys 49", state: "connected", onmidimessage: null };
const access: any = { inputs: new Map([["keys-1", input]]), outputs: new Map(), onstatechange: null };

function jsonResponse(body: unknown) { return { ok: true, status: 200, json: async () => body } as Response; }
async function flush() { await act(async () => { for (let i = 0; i < 12; i += 1) await Promise.resolve(); }); }
async function mount() { await act(async () => { root.render(<Salaryman1999 />); }); await flush(); }
function el(testId: string) {
  const target = container.querySelector(`[data-testid="${testId}"]`) as HTMLElement | null;
  if (!target) throw new Error(`Missing element: ${testId}`);
  return target;
}
function click(testId: string) { const target = el(testId); act(() => target.click()); }
function select(testId: string, value: string) {
  const target = el(testId) as HTMLSelectElement;
  act(() => {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set?.call(target, value);
    target.dispatchEvent(new Event("change", { bubbles: true }));
  });
}
async function midi(...bytes: number[]) {
  act(() => input.onmidimessage({ data: new Uint8Array(bytes) }));
  await flush();
}
async function savedTracks() {
  click("button-save-project");
  await flush();
  const put = [...h.apiFetch.mock.calls].reverse().find(([path, init]) => path === "/api/vault/entries/77" && init?.method === "PUT");
  return JSON.parse(JSON.parse(String(put![1].body)).content).tracks as any[];
}

beforeEach(() => {
  currentProject = JSON.stringify(savedProject);
  workletNodes.length = 0;
  createdNodes.length = 0;
  input.onmidimessage = null;
  access.onstatechange = null;
  window.localStorage.removeItem("salaryman.1999-midi-input.v1");
  h.apiFetch.mockReset();
  h.apiFetch.mockImplementation(async (path: string, init?: RequestInit) => {
    const entry = () => ({ id: 77, title: "Engine check", content: currentProject, entryType: "1999_project", tags: [], folder: "/1999", updatedAt: "2026-12-11T00:00:00.000Z" });
    if (path === "/api/vault/entries?folder=%2F1999") return jsonResponse({ entries: [entry()] });
    if (path === "/api/vault/entries/77" && init?.method === "PUT") {
      currentProject = JSON.parse(String(init.body)).content;
      return jsonResponse({ entry: entry() });
    }
    return jsonResponse({ error: `Unexpected request: ${path}` });
  });
  Object.defineProperty(navigator, "requestMIDIAccess", { configurable: true, value: vi.fn(async () => access) });
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.stubGlobal("AudioWorkletNode", FakeAudioWorkletNode);
  vi.stubGlobal("confirm", vi.fn(() => true));
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  delete (navigator as any).requestMIDIAccess;
  vi.unstubAllGlobals();
});

describe("1999 MIDI input and engine packs", () => {
  it("lists engine packs as machines and keeps each lane's patch and presets", async () => {
    await mount();
    const machineOptions = [...(el("select-machine") as HTMLSelectElement).options].map(option => option.value);
    expect(machineOptions).toEqual(expect.arrayContaining(["fm6", "va", "acid", "kit808", "kit909", "breaks"]));
    expect(el("panel-engine-acid").textContent).toContain("303-style");

    select("select-engine-preset", "screamer");
    select("select-machine", "fm6");
    expect(el("panel-engine-fm6")).toBeTruthy();
    select("select-engine-preset", "glass-bell");
    expect(el("text-fm-algorithm").textContent).toContain("ALG 5");

    click("row-track-trk-kit");
    expect(el("panel-engine-kit808").textContent).toContain("BD");
    select("select-engine-preset", "electro");

    const tracks = await savedTracks();
    expect(tracks[0].machineId).toBe("fm6");
    expect(tracks[0].engine.presetId).toBe("glass-bell");
    expect(tracks[1].engine.presetId).toBe("electro");
    expect(tracks[1].padPatterns).toHaveLength(16);
  });

  it("plays MIDI notes through the chosen input lane and step-records pitch, accent and gate", async () => {
    await mount();
    click("button-connect-midi-in");
    await flush();
    expect((el("select-midi-input") as HTMLSelectElement).value).toBe("keys-1");

    // Input lane is independent of the selected lane.
    click("row-track-trk-op");
    select("select-midi-input-lane", "trk-acid");
    expect(el("row-track-trk-acid").textContent).toContain("IN");

    click("button-midi-record");
    expect(el("text-midi-record-mode").textContent).toBe("STEP 01");

    await midi(0x90, 45, 120);
    const acid = workletNodes.find(node => node.processorName === "salaryman-1999-acid");
    expect(acid).toBeDefined();
    expect(acid.port.postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: "on", note: 45, velocity: 120 }));
    await midi(0x80, 45, 0);
    expect(acid.port.postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: "off", note: 45 }));
    expect(el("text-midi-record-mode").textContent).toBe("STEP 02");

    await midi(0x90, 48, 80);
    await midi(0x90, 48, 0); // running-status style note off
    expect(el("text-midi-record-mode").textContent).toBe("STEP 03");

    // Pitch bend and CC go to the engine; CC7 moves the lane's mixer level.
    await midi(0xe0, 0, 96);
    expect(acid.port.postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: "bend" }));
    await midi(0xb0, 74, 127);
    expect(acid.port.postMessage).toHaveBeenCalledWith({ type: "params", params: expect.objectContaining({ cutoff: 100 }) });
    await midi(0xb0, 7, 127);

    const tracks = await savedTracks();
    const bass = tracks.find(track => track.id === "trk-acid");
    expect(bass.steps.slice(0, 3)).toEqual([120, 80, 0]);
    expect(bass.stepNotes.slice(0, 3)).toEqual([45, 48, -1]);
    expect(bass.stepFlags.slice(0, 2)).toEqual([1, 0]);
    expect(bass.volume).toBe(100);
    expect(tracks.find(track => track.id === "trk-op").steps.every((step: number) => step === 0)).toBe(true);
  });

  it("maps General MIDI drum notes onto kit voices and records them on the voice rows", async () => {
    await mount();
    click("button-connect-midi-in");
    await flush();
    click("row-track-trk-kit");
    click("button-midi-record");

    const before = createdNodes.length;
    await midi(0x99, 38, 100); // snare on channel 10
    expect(createdNodes.length).toBeGreaterThan(before);
    expect(el("status-midi-input").textContent).toContain("SD");
    await midi(0x89, 38, 0);
    await midi(0x99, 42, 90); // closed hat
    await midi(0x89, 42, 0);

    const kit = (await savedTracks()).find(track => track.id === "trk-kit");
    expect(kit.padPatterns[1][0]).toBe(100);
    expect(kit.padPatterns[8][1]).toBe(90);
  });

  it("sequences engine lanes during playback and records CC automation live", async () => {
    currentProject = JSON.stringify({
      ...savedProject,
      tracks: [lane("trk-acid", "Bass", "acid", { steps: [110, ...Array(15).fill(0)], stepNotes: [40, ...Array(15).fill(-1)] })],
    });
    await mount();
    click("button-connect-midi-in");
    await flush();
    click("button-midi-record");
    click("button-toggle-playback");
    await act(async () => { await new Promise(resolve => window.setTimeout(resolve, 40)); });
    await flush();
    const acid = workletNodes.find(node => node.processorName === "salaryman-1999-acid");
    expect(acid.port.postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: "on", note: 40, velocity: 110 }));
    expect(el("text-midi-record-mode").textContent).toContain("LIVE");

    await midi(0xb0, 74, 64);
    click("button-toggle-playback");
    expect(acid.port.postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: "panic" }));
    await flush();
    expect(el("row-track-automation").textContent).toContain("CUTOFF");

    const bass = (await savedTracks())[0];
    expect(bass.automation).toHaveLength(1);
    expect(bass.automation[0].cc).toBe(74);
    expect(bass.automation[0].values.filter((value: number) => value === 64)).toHaveLength(1);
  });

  it("rejects stored engine patches with unknown parameters", async () => {
    currentProject = JSON.stringify({
      ...savedProject,
      name: "Tampered",
      tracks: [lane("trk-acid", "Bass", "acid", { engine: { presetId: "custom", params: { cutoff: 500 } } })],
    });
    await mount();
    expect((el("input-project-name") as HTMLInputElement).value).not.toBe("Tampered");
  });
});
