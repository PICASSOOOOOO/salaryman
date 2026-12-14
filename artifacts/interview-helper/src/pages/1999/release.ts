/**
 * PTU-only 1999 features: original engine packs and MIDI instrument input
 * (input-lane routing and MIDI recording). Enabled in development and in
 * production builds made for the PTU channel (VITE_GAME_RELEASE_CHANNEL=ptu).
 * PU keeps the previous sampler-pad MIDI input until these are promoted.
 */
export function is1999PtuEnabled(env: { PROD?: boolean; VITE_GAME_RELEASE_CHANNEL?: string } = import.meta.env): boolean {
  return !env.PROD || String(env.VITE_GAME_RELEASE_CHANNEL ?? "").toLowerCase() === "ptu";
}

export const PTU_1999_FEATURES = is1999PtuEnabled();
