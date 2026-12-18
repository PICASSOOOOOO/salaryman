/**
 * SALARYMAN sim is PTU only. Enabled in development and in production builds
 * made for the PTU channel (VITE_GAME_RELEASE_CHANNEL=ptu). PU builds never
 * register the widget or its route, so the sim chunk is never fetched there.
 */
export function isSalarymanSimEnabled(
  env: { PROD?: boolean; VITE_GAME_RELEASE_CHANNEL?: string } = ((import.meta as unknown as { env?: { PROD?: boolean; VITE_GAME_RELEASE_CHANNEL?: string } }).env ?? {}),
): boolean {
  return !env.PROD || String(env.VITE_GAME_RELEASE_CHANNEL ?? "").toLowerCase() === "ptu";
}

export const SALARYMAN_SIM_ENABLED = isSalarymanSimEnabled();

/** Route the SALARYMAN widget frame loads. Only THE OFFICE grid links to it. */
export const SALARYMAN_SIM_PATH = "/salaryman";
