/** SALARYMAN widget settings. Stored and shown only inside the widget. */
export type SimSettings = { muted: boolean };

export const SIM_SETTINGS_KEY = "salaryman.sim.settings";
export const DEFAULT_SIM_SETTINGS: SimSettings = { muted: false };

export function loadSimSettings(storage: Pick<Storage, "getItem"> | undefined = globalThis.localStorage): SimSettings {
  try {
    const raw = storage?.getItem(SIM_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SIM_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<SimSettings>;
    return { muted: parsed.muted === true };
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
