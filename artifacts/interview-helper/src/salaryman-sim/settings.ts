/** SALARYMAN widget settings. Stored and shown only inside the widget. */
/** How much of the lit painting shows under the letters: 0 letters only, 1 soft, 2 painted. */
export type PaintLevel = 0 | 1 | 2;
export const PAINT_MIX: Record<PaintLevel, number> = { 0: 0.08, 1: 0.3, 2: 0.62 };
/** Graphics quality, the same choices on every device (user, Dec 17). AUTO starts at HIGH and steps down only if frames drop. */
export type Quality = "auto" | "high" | "medium" | "low";
export const QUALITY: Record<Exclude<Quality, "auto">, { pr: number; scale: number; lights: number; shadow: number }> = {
  high: { pr: 1.5, scale: 0.5, lights: 12, shadow: 1024 },
  medium: { pr: 1, scale: 0.4, lights: 8, shadow: 512 },
  low: { pr: 1, scale: 0.3, lights: 4, shadow: 512 },
};
let currentQuality: Quality = "auto";
let qualityVersion = 0;
export const setQuality = (q: Quality) => { if (q !== currentQuality) { currentQuality = q; qualityVersion++; } };
export const getQuality = () => ({ q: currentQuality, v: qualityVersion });
export type Volumes = { master: number; music: number; ambience: number; voices: number; effects: number };
export const DEFAULT_VOLUMES: Volumes = { master: 0.8, music: 0.8, ambience: 0.8, voices: 0.9, effects: 0.8 };
/** SETTINGS > SOUND has a mixer and SETTINGS > GRAPHICS has brightness and shadows (user, Dec 17). */
export type SimSettings = { muted: boolean; paint: PaintLevel; fps: boolean; quality: Quality; volume: Volumes; brightness: number; shadows: boolean; clean: boolean; view: SimView };
/** FULL = the 3D look (desktop, Steam); SIMPLE = shapes, letters and numbers, one per tile (phones); AUTO picks by device */
export type SimView = "auto" | "full" | "simple";

/** The renderer reads brightness and shadows each frame, so a change shows at once. */
const look = { brightness: 1, shadows: true, clean: true, view: "auto" };
export const setLook = (l: Partial<typeof look>) => { Object.assign(look, l); };
export const getLook = () => look;

/** Frames per second as the renderer measures it (the FPS meter reads this). */
export const perf = { fps: 0 };

/** The renderer reads this each frame, so the menu change shows at once. */
let currentPaint: PaintLevel = 1;
export const setPaintLevel = (l: PaintLevel) => { currentPaint = l; };
export const getPaintMix = () => PAINT_MIX[currentPaint];

export const SIM_SETTINGS_KEY = "salaryman.sim.settings";
export const DEFAULT_SIM_SETTINGS: SimSettings = { muted: false, paint: 1, fps: false, quality: "auto", volume: { ...DEFAULT_VOLUMES }, brightness: 1, shadows: true, clean: true, view: "auto" };

export function loadSimSettings(storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): SimSettings {
  try {
    const raw = storage?.getItem(SIM_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SIM_SETTINGS, volume: { ...DEFAULT_VOLUMES } };
    const parsed = JSON.parse(raw) as Partial<SimSettings>;
    return { muted: parsed.muted === true, paint: parsed.paint === 0 || parsed.paint === 2 ? parsed.paint : 1, fps: parsed.fps === true, quality: (["auto", "high", "medium", "low"] as const).includes(parsed.quality as Quality) ? (parsed.quality as Quality) : "auto",
      volume: { ...DEFAULT_VOLUMES, ...Object.fromEntries(Object.entries(parsed.volume ?? {}).filter(([, v]) => typeof v === "number" && v >= 0 && v <= 1)) },
      brightness: typeof parsed.brightness === "number" && parsed.brightness >= 0.6 && parsed.brightness <= 1.4 ? parsed.brightness : 1,
      shadows: parsed.shadows !== false, clean: parsed.clean !== false, view: parsed.view === "full" || parsed.view === "simple" ? parsed.view : "auto" };
  } catch {
    return { ...DEFAULT_SIM_SETTINGS, volume: { ...DEFAULT_VOLUMES } };
  }
}

export function saveSimSettings(settings: SimSettings, storage: Pick<Storage, "setItem"> | undefined = globalThis.localStorage): void {
  try {
    storage?.setItem(SIM_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Private mode / quota: settings just won't persist.
  }
}
