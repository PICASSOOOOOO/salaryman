import type { Request } from "express";
import twilio from "twilio";
import { getPublicHost } from "./public-base-url";

export function validateTwilioWebhook(req: Request): boolean {
  const authToken = process.env.TWILIO_AUTH_TOKEN;
  const signature = req.headers["x-twilio-signature"];
  if (!authToken || typeof signature !== "string" || !signature) return false;

  const protocol = String(req.headers["x-forwarded-proto"] ?? "https").split(",")[0].trim();
  const host = String(req.headers.host ?? "").split(",")[0].trim();
  if (!host || !["http", "https"].includes(protocol)) return false;
  const url = `${protocol}://${host}${req.originalUrl}`;
  if (twilio.validateRequest(authToken, signature, url, req.body ?? {})) return true;

  try {
    const publicHost = getPublicHost(req);
    if (publicHost && publicHost !== host) {
      const alternateUrl = `https://${publicHost}${req.originalUrl}`;
      if (twilio.validateRequest(authToken, signature, alternateUrl, req.body ?? {})) return true;
    }
  } catch {
    // A missing public URL must not weaken signature validation.
  }
  return false;
}
