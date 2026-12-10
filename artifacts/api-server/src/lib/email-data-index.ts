import { inArray, or, sql } from "drizzle-orm";
import { featureTrialsTable, subscribersTable } from "@workspace/db";
import { createAppDataBlindIndexCandidates } from "@workspace/db/app-data-crypto";

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

export function featureTrialEmailCandidates(email: string): string[] {
  const normalized = normalizeEmail(email);
  return normalized
    ? createAppDataBlindIndexCandidates(normalized, "feature_trials.email.index")
    : [];
}

export function subscriberEmailIndex(email: string): string {
  const normalized = normalizeEmail(email);
  if (!normalized) throw new Error("A valid email is required");
  return normalized;
}

export function featureTrialEmailCondition(email: string) {
  const normalized = normalizeEmail(email);
  if (!normalized) throw new Error("A valid email is required");
  return or(
    inArray(featureTrialsTable.emailIndex, featureTrialEmailCandidates(normalized)),
    sql`lower(trim(${featureTrialsTable.email})) = ${normalized}`,
  )!;
}

export function subscriberEmailCondition(email: string) {
  const normalized = normalizeEmail(email);
  if (!normalized) throw new Error("A valid email is required");
  const candidates = createAppDataBlindIndexCandidates(normalized, "subscribers.email.index");
  return or(
    inArray(subscribersTable.emailIndex, candidates),
    sql`lower(trim(${subscribersTable.email})) = ${normalized}`,
  )!;
}
