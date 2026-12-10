import { createHash } from "node:crypto";
import { createAppDataBlindIndexCandidates } from "@workspace/db/app-data-crypto";

export function hashReferralToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function referralEmailIndexCandidates(email: string): string[] {
  return createAppDataBlindIndexCandidates(
    email.trim().toLowerCase(),
    "referral_invites.target_email.index",
  );
}

export function referralPhoneIndexCandidates(phone: string): string[] {
  return createAppDataBlindIndexCandidates(
    phone.trim(),
    "referral_invites.target_phone.index",
  );
}
