/**
 * The public /feedback page is PTU only for now: on in development and in
 * PTU-channel production builds (VITE_GAME_RELEASE_CHANNEL=ptu). PU builds
 * have no route and no footer link.
 */
export function isFeedbackEnabled(env: { PROD?: boolean; VITE_GAME_RELEASE_CHANNEL?: string } = import.meta.env): boolean {
  return !env.PROD || String(env.VITE_GAME_RELEASE_CHANNEL ?? "").toLowerCase() === "ptu";
}

export const FEEDBACK_ENABLED = isFeedbackEnabled();

// Google Business Profile place ID for the "Write a review" link.
// Leave VITE_GOOGLE_PLACE_ID unset and the Google button stays hidden.
export const GOOGLE_PLACE_ID = String(import.meta.env.VITE_GOOGLE_PLACE_ID ?? "").trim();
