/** SALARYMAN widget settings. Stored and shown only inside the widget. */
/** How much of the lit painting shows under the letters: 0 letters only, 1 soft, 2 painted. */
export type PaintLevel = 0 | 1 | 2;
export const PAINT_MIX: Record<PaintLevel, number> = { 0: 0.08, 1: 0.3, 2: 0.62 };
export type SimSettings = { muted: boolean; paint: PaintLevel; fps: boolean };

/** Frames per second as the renderer measures it (the FPS meter reads this). */
export const perf = { fps: 0 };

/** The renderer reads this each frame, so the menu change shows at once. */
let currentPaint: PaintLevel = 1;
export const setPaintLevel = (l: PaintLevel) => { currentPaint = l; };
export const getPaintMix = () => PAINT_MIX[currentPaint];

export const SIM_SETTINGS_KEY = "salaryman.sim.settings";
export const DEFAULT_SIM_SETTINGS: SimSettings = { muted: false, paint: 1, fps: false };

export function loadSimSettings(storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): SimSettings {
  try {
    const raw = storage?.getItem(SIM_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SIM_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<SimSettings>;
    return { muted: parsed.muted === true, paint: parsed.paint === 0 || parsed.paint === 2 ? parsed.paint : 1, fps: parsed.fps === true };
  } catch {
    return { ...DEFAULT_SIM_SETTINGS };
  }
}

export function saveSimSettings(settings: SimSettings, storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(SIM_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Private mode / quota: settings just won't persist.
  }
}
