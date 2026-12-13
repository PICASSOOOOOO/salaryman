/**
 * THE FIELD is PTU only, same rule as the SALARYMAN sim: on in development and in
 * PTU-channel production builds (VITE_GAME_RELEASE_CHANNEL=ptu); PU builds never show it.
 */
export function isFieldEnabled(
  env: { PROD?: boolean; VITE_GAME_RELEASE_CHANNEL?: string } = import.meta.env,
): boolean {
  return !env.PROD || String(env.VITE_GAME_RELEASE_CHANNEL ?? "").toLowerCase() === "ptu";
}

export const FIELD_ENABLED = isFieldEnabled();
