import { Resend } from "resend";
import { getUncachableResendClient as getReplitResendClient } from "./resend";

/**
 * Uses the direct provider key on Render while preserving the existing Replit
 * connector as the local/development fallback.
 */
export async function getUncachableResendClient() {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return getReplitResendClient();
  const fromEmail = process.env.RESEND_FROM_EMAIL?.trim();
  if (!fromEmail) {
    throw new Error("RESEND_FROM_EMAIL is required when RESEND_API_KEY is configured.");
  }

  return {
    client: new Resend(apiKey),
    fromEmail,
  };
}
