import { useMemo, useRef, useState } from "react";
import { Plus } from "lucide-react";
import { generateSlicePattern, type BreakPatternName } from "./engines/breaks";
import { FM_ALGORITHMS } from "./engines/fm6";
import {
  STEP_FLAG_ACCENT,
  STEP_FLAG_SLIDE,
  resolvedEngineParams,
  type EngineDefinition,
  type EngineParamSpec,
  type EnginePatch,
} from "./engines";
import { noteNameForMidi } from "./sampler-chops";

export type BreakSlicerState = { audioTrackId: number | null; bars: 1 | 2 | 4; slices: 8 | 16; sliceSteps: number[] };

export type EngineTrackView = {
  id: string;
  name: string;
  steps: number[];
  engine?: EnginePatch;
  stepNotes?: number[];
  stepFlags?: number[];
  stepGates?: number[];
  padPatterns?: number[][];
  breakSlicer?: BreakSlicerState;
};

type Props = {
  engine: EngineDefinition;
  track: EngineTrackView;
  defaultNoteForStep: (stepIndex: number) => number;
  playhead: number;
  isPlaying: boolean;
  disabled: boolean;
  selectedPadIndex: number;
  librarySamples: { id: number; title: string }[];
  isAuthenticated: boolean;
  isUploading: boolean;
  onSelectPad: (index: number) => void;
  onPatchChange: (patch: EnginePatch) => void;
  onTrackChange: (updater: (track: EngineTrackView) => EngineTrackView) => void;
  onAudition: (note: number, velocity: number) => void;
  onUploadBreak: (file: File) => void;
};

const BREAK_PATTERNS: { id: BreakPatternName; label: string }[] = [
  { id: "straight", label: "Straight" },
  { id: "reverse", label: "Reverse" },
  { id: "half", label: "Half" },
  { id: "stutter", label: "Stutter" },
  { id: "shuffle", label: "Shuffle" },
];

function ParamControl({ spec, value, disabled, onChange }: { spec: EngineParamSpec; value: number; disabled: boolean; onChange: (value: number) => void }) {
  const id = `engine-param-${spec.id}`;
  if (spec.options) {
    return (
      <label className="n-mpc-field n-engine-param" htmlFor={id}>
        <span>{spec.label}</span>
        <select id={id} value={value} disabled={disabled} onChange={event => onChange(Number(event.target.value))} data-testid={`select-engine-${spec.id}`}>
          {spec.options.map((option, index) => <option key={option} value={spec.min + index}>{option}</option>)}
        </select>
      </label>
    );
  }
  return (
    <label className="n-mpc-field n-engine-param" htmlFor={id}>
      <span>{spec.label} · {spec.step < 1 ? value.toFixed(1) : value}</span>
      <input id={id} type="range" min={spec.min} max={spec.max} step={spec.step} value={value} disabled={disabled} onChange={event => onChange(Number(event.target.value))} data-testid={`input-engine-${spec.id}`} />
    </label>
  );
}

export default function EnginePanel(props: Props) {
  const { engine, track, disabled } = props;
  const params = useMemo(() => resolvedEngineParams(engine.id, track.engine), [engine.id, track.engine]);
  const groups = useMemo(() => {
    const map = new Map<string, EngineParamSpec[]>();
    engine.params.forEach(spec => {
      const group = spec.group ?? "PATCH";
      if (engine.kind === "drums" && group === "VOICES") return;
      map.set(group, [...(map.get(group) ?? []), spec]);
    });
    return [...map.entries()];
  }, [engine]);
  const [group, setGroup] = useState(groups[0]?.[0] ?? "PATCH");
  const [selectedStep, setSelectedStep] = useState(0);
  const breakFileRef = useRef<HTMLInputElement | null>(null);
  const activeGroup = groups.find(([name]) => name === group) ?? groups[0];
  const presetId = track.engine?.presetId ?? engine.presets[0]?.id ?? "init";

  const setParam = (id: string, value: number) => {
    props.onPatchChange({ presetId: "custom", params: { ...params, [id]: value } });
  };

  const applyPreset = (id: string) => {
    const preset = engine.presets.find(candidate => candidate.id === id);
    if (preset) props.onPatchChange({ presetId: preset.id, params: { ...preset.params } });
  };

  const stepNote = (index: number) => {
    const recorded = track.stepNotes?.[index];
    return typeof recorded === "number" && recorded >= 0 ? recorded : props.defaultNoteForStep(index);
  };

  const editStep = (changes: { note?: number; flagsToggle?: number; gate?: number }) => {
    props.onTrackChange(current => {
      const next = { ...current };
      if (changes.note !== undefined) {
        const notes = [...(current.stepNotes ?? Array(16).fill(-1))];
        notes[selectedStep] = Math.max(0, Math.min(127, changes.note));
        next.stepNotes = notes;
      }
      if (changes.flagsToggle !== undefined) {
        const flags = [...(current.stepFlags ?? Array(16).fill(0))];
        flags[selectedStep] ^= changes.flagsToggle;
        next.stepFlags = flags;
      }
      if (changes.gate !== undefined) {
        const gates = [...(current.stepGates ?? Array(16).fill(1))];
        gates[selectedStep] = changes.gate;
        next.stepGates = gates;
      }
      return next;
    });
  };

  const breakState: BreakSlicerState = track.breakSlicer ?? { audioTrackId: null, bars: 1, slices: 16, sliceSteps: generateSlicePattern("straight", 16) };
  const updateBreak = (changes: Partial<BreakSlicerState>) => props.onTrackChange(current => ({
    ...current,
    breakSlicer: { ...breakState, ...current.breakSlicer, ...changes },
  }));

  return (
    <div className="n-engine" data-engine={engine.id} data-testid={`panel-engine-${engine.id}`}>
      <div className="n-engine-screen">
        <div className="n-native-screen-head">
          <span>{engine.name} · {engine.descriptor}</span>
          <span>ORIGINAL ENGINE</span>
        </div>
        <strong>{track.name}</strong>
        <label className="n-mpc-field">
          <span>PRESET</span>
          <select value={engine.presets.some(preset => preset.id === presetId) ? presetId : "custom"} disabled={disabled} onChange={event => applyPreset(event.target.value)} data-testid="select-engine-preset">
            {!engine.presets.some(preset => preset.id === presetId) && <option value="custom">Custom</option>}
            {engine.presets.map(preset => <option key={preset.id} value={preset.id}>{preset.name}</option>)}
          </select>
        </label>
      </div>

      {engine.kind === "drums" && (
        <div className="n-mpc-pad-grid n-engine-voices" role="group" aria-label={`${engine.name} voices`}>
          {(engine.voices ?? []).map((voice, index) => {
            const hits = (track.padPatterns?.[index] ?? []).filter(Boolean).length;
            return (
              <button
                key={voice}
                type="button"
                className={`n-mpc-pad${props.selectedPadIndex === index ? " is-selected" : ""}`}
                aria-pressed={props.selectedPadIndex === index}
                onClick={() => { props.onSelectPad(index); props.onAudition(index, 110); }}
                data-testid={`button-engine-voice-${index + 1}`}
              >
                <strong>{voice}</strong>
                <span>{hits ? `${hits} HITS` : "—"}</span>
              </button>
            );
          })}
        </div>
      )}

      {engine.kind === "drums" && (
        <div className="n-engine-group">
          {engine.params.filter(spec => spec.group === "VOICES").filter((_, index) => index === props.selectedPadIndex).map(spec => (
            <ParamControl key={spec.id} spec={{ ...spec, label: `${spec.label} LEVEL` }} value={params[spec.id]} disabled={disabled} onChange={value => setParam(spec.id, value)} />
          ))}
        </div>
      )}

      {engine.kind === "slicer" && (
        <div className="n-engine-break" data-testid="section-break-slicer">
          <label className="n-mpc-field">
            <span>LOOP</span>
            <select value={breakState.audioTrackId ?? ""} disabled={disabled || props.isPlaying} onChange={event => updateBreak({ audioTrackId: event.target.value ? Number(event.target.value) : null })} data-testid="select-break-sample">
              <option value="">Choose audio from library</option>
              {props.librarySamples.map(sample => <option key={sample.id} value={sample.id}>{sample.title}</option>)}
            </select>
          </label>
          <input
            ref={breakFileRef}
            className="n-screen-reader"
            type="file"
            accept="audio/*,.wav,.mp3,.m4a,.aac,.ogg,.opus,.webm,.flac"
            onChange={event => {
              const file = event.currentTarget.files?.[0];
              if (file) props.onUploadBreak(file);
              event.currentTarget.value = "";
            }}
            data-testid="input-break-upload"
          />
          <button className="n-btn" type="button" disabled={disabled || props.isUploading} onClick={() => breakFileRef.current?.click()} data-testid="button-break-upload">
            <Plus size={12} /> {props.isUploading ? "Importing" : props.isAuthenticated ? "Upload loop" : "Sign in to upload"}
          </button>
          <div className="n-mpc-trim">
            <label className="n-mpc-field"><span>BARS</span><select value={breakState.bars} disabled={disabled} onChange={event => updateBreak({ bars: Number(event.target.value) as 1 | 2 | 4 })} data-testid="select-break-bars">
              {[1, 2, 4].map(bars => <option key={bars} value={bars}>{bars}</option>)}
            </select></label>
            <label className="n-mpc-field"><span>SLICES</span><select value={breakState.slices} disabled={disabled} onChange={event => {
              const slices = Number(event.target.value) as 8 | 16;
              updateBreak({ slices, sliceSteps: breakState.sliceSteps.map(slice => Math.min(slices - 1, slice)) });
            }} data-testid="select-break-slices">
              {[8, 16].map(count => <option key={count} value={count}>{count}</option>)}
            </select></label>
          </div>
          <div className="n-engine-chips" role="group" aria-label="Slice patterns">
            {BREAK_PATTERNS.map(pattern => (
              <button key={pattern.id} type="button" className="n-btn" disabled={disabled} onClick={() => updateBreak({ sliceSteps: generateSlicePattern(pattern.id, breakState.slices, Date.now()) })} data-testid={`button-break-pattern-${pattern.id}`}>{pattern.label}</button>
            ))}
          </div>
          <div className="n-engine-steps" role="group" aria-label="Slice per step">
            {breakState.sliceSteps.map((slice, index) => (
              <button
                key={index}
                type="button"
                className={`n-engine-step${track.steps[index] ? " is-on" : ""}${props.isPlaying && props.playhead === index ? " is-playhead" : ""}`}
                title="Click: next slice · Shift-click: previous"
                aria-label={`Step ${index + 1} plays slice ${slice + 1}`}
                disabled={disabled}
                onClick={event => {
                  const delta = event.shiftKey ? -1 : 1;
                  const next = [...breakState.sliceSteps];
                  next[index] = (slice + delta + breakState.slices) % breakState.slices;
                  updateBreak({ sliceSteps: next });
                  props.onAudition(next[index], 110);
                }}
                data-testid={`button-break-step-${index + 1}`}
              >
                {slice + 1}
              </button>
            ))}
          </div>
        </div>
      )}

      {engine.kind === "melodic" && (
        <div className="n-engine-stepedit" data-testid="section-engine-step-edit">
          <div className="n-engine-steps" role="group" aria-label="Step notes">
            {track.steps.map((velocity, index) => {
              const flags = track.stepFlags?.[index] ?? 0;
              return (
                <button
                  key={index}
                  type="button"
                  className={`n-engine-step${velocity ? " is-on" : ""}${selectedStep === index ? " is-selected" : ""}${props.isPlaying && props.playhead === index ? " is-playhead" : ""}`}
                  aria-pressed={selectedStep === index}
                  aria-label={`Step ${index + 1} ${noteNameForMidi(stepNote(index))}${flags & STEP_FLAG_ACCENT ? " accent" : ""}${flags & STEP_FLAG_SLIDE ? " slide" : ""}`}
                  onClick={() => setSelectedStep(index)}
                  data-testid={`button-engine-step-${index + 1}`}
                >
                  <span>{noteNameForMidi(stepNote(index))}</span>
                  <em>{flags & STEP_FLAG_ACCENT ? "A" : ""}{flags & STEP_FLAG_SLIDE ? "S" : ""}</em>
                </button>
              );
            })}
          </div>
          <div className="n-engine-chips">
            <button className="n-btn" type="button" disabled={disabled} onClick={() => editStep({ note: stepNote(selectedStep) - 12 })} data-testid="button-step-oct-down">−OCT</button>
            <button className="n-btn" type="button" disabled={disabled} onClick={() => editStep({ note: stepNote(selectedStep) - 1 })} data-testid="button-step-note-down">−1</button>
            <span className="n-engine-note" data-testid="text-step-note">{String(selectedStep + 1).padStart(2, "0")} · {noteNameForMidi(stepNote(selectedStep))}</span>
            <button className="n-btn" type="button" disabled={disabled} onClick={() => editStep({ note: stepNote(selectedStep) + 1 })} data-testid="button-step-note-up">+1</button>
            <button className="n-btn" type="button" disabled={disabled} onClick={() => editStep({ note: stepNote(selectedStep) + 12 })} data-testid="button-step-oct-up">+OCT</button>
            <button className={`n-btn${(track.stepFlags?.[selectedStep] ?? 0) & STEP_FLAG_ACCENT ? " is-learning" : ""}`} type="button" disabled={disabled} onClick={() => editStep({ flagsToggle: STEP_FLAG_ACCENT })} data-testid="button-step-accent">Accent</button>
            <button className={`n-btn${(track.stepFlags?.[selectedStep] ?? 0) & STEP_FLAG_SLIDE ? " is-learning" : ""}`} type="button" disabled={disabled} onClick={() => editStep({ flagsToggle: STEP_FLAG_SLIDE })} data-testid="button-step-slide">Slide</button>
            <label className="n-bpm">GATE <select value={track.stepGates?.[selectedStep] ?? (engine.id === "acid" ? 0.5 : 1)} disabled={disabled} onChange={event => editStep({ gate: Number(event.target.value) })} data-testid="select-step-gate">
              {[0.25, 0.5, 0.75, 1, 2, 4, 8, 16].map(gate => <option key={gate} value={gate}>{gate}</option>)}
            </select></label>
            <button className="n-btn" type="button" disabled={disabled} onClick={() => props.onAudition(stepNote(selectedStep), 110)} data-testid="button-step-audition">▶</button>
          </div>
        </div>
      )}

      {groups.length > 1 && (
        <div className="n-engine-chips" role="tablist" aria-label="Parameter groups">
          {groups.map(([name]) => (
            <button key={name} type="button" role="tab" aria-selected={activeGroup?.[0] === name} className={`n-btn${activeGroup?.[0] === name ? " is-learning" : ""}`} onClick={() => setGroup(name)} data-testid={`tab-engine-group-${name.toLowerCase()}`}>{name}</button>
          ))}
        </div>
      )}
      {engine.id === "fm6" && activeGroup?.[0] === "GLOBAL" && <FmAlgorithmView algorithm={params.algorithm} />}
      <div className="n-engine-group">
        {activeGroup?.[1].map(spec => (
          <ParamControl key={spec.id} spec={spec} value={params[spec.id]} disabled={disabled} onChange={value => setParam(spec.id, value)} />
        ))}
      </div>
    </div>
  );
}

function FmAlgorithmView({ algorithm }: { algorithm: number }) {
  const alg = FM_ALGORITHMS[Math.max(1, Math.min(32, algorithm)) - 1];
  return (
    <p className="n-engine-alg" data-testid="text-fm-algorithm">
      ALG {algorithm} · CARRIERS {alg.carriers.join(" ")} · {alg.mods.map(([source, target]) => `${source}→${target}`).join(" ") || "NO MOD"} · FB {alg.feedback}
    </p>
  );
}
