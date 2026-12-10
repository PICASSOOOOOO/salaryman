import { createAppDataBlindIndexCandidates } from "@workspace/db/app-data-crypto";

function normalizedPhone(value: unknown): string {
  return typeof value === "string" ? value.replace(/\D/g, "") : "";
}

function normalizedRecordingPath(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

export function withCallHistoryIndexes<T extends object>(
  values: T,
): T & { recipientNumberIndex?: string | null; recordingUrlIndex?: string | null } {
  const fields = values as Record<string, unknown>;
  return {
    ...values,
    ...("recipientNumber" in fields
      ? { recipientNumberIndex: normalizedPhone(fields.recipientNumber) || null }
      : {}),
    ...("recordingUrl" in fields
      ? { recordingUrlIndex: normalizedRecordingPath(fields.recordingUrl) || null }
      : {}),
  };
}

export function callHistoryPhoneIndexCandidates(value: unknown): string[] {
  const normalized = normalizedPhone(value);
  return normalized
    ? createAppDataBlindIndexCandidates(normalized, "call_history.recipient_number.index")
    : [];
}

export function callHistoryRecordingUrlIndexCandidates(value: unknown): string[] {
  const normalized = normalizedRecordingPath(value);
  return normalized
    ? createAppDataBlindIndexCandidates(normalized, "call_history.recording_url.index")
    : [];
}
