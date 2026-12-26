import type { CorsOptions, CorsOptionsDelegate } from "cors";
import type { Request } from "express";
import { getConfiguredPublicBaseUrl } from "./public-base-url";

const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
const originOf = (url: string | null | undefined): string | null => { try { return url ? new URL(url).origin : null; } catch { return null; } };

/** Pages allowed to call us as the signed-in person: this site itself, its public address, and this computer while developing. */
export function isOwnOrigin(origin: string, host: string | undefined): boolean {
  const from = originOf(origin);
  if (!from) return false;
  if (from === originOf(getConfiguredPublicBaseUrl())) return true;
  if (host && new URL(from).host === host) return true;
  return process.env.NODE_ENV !== "production" && LOCAL.test(from);
}

/** Any other site may still read public answers (or use its own API key), but never with the visitor's sign-in. */
export const corsPolicy: CorsOptionsDelegate<Request> = (req, done) => {
  const origin = req.headers.origin;
  const options: CorsOptions = origin && isOwnOrigin(origin, req.headers.host) ? { origin: true, credentials: true } : { origin: "*" };
  done(null, options);
};
