import { decryptAppData, encryptAppData, isAppDataEnvelope } from "@workspace/db/app-data-crypto";

export type ProtectedRecordType = "credential" | "browser_session" | "scraped_data";

export interface ProtectedRecordPayload {
  label: string;
  siteOrigin?: string;
  username?: string;
  password?: string;
  sessionState?: unknown;
  sourceUrl?: string;
  capturedAt?: string;
  title?: string;
  content?: string;
  author?: string;
  description?: string;
}

function recordContext(ownerUserId: string, recordId: string, recordType: ProtectedRecordType): string {
  return `vault-protected-record:${ownerUserId}:${recordId}:${recordType}`;
}

export function encryptProtectedRecord(
  ownerUserId: string,
  recordId: string,
  recordType: ProtectedRecordType,
  payload: ProtectedRecordPayload,
): string {
  return encryptAppData(JSON.stringify(payload), recordContext(ownerUserId, recordId, recordType));
}

export function decryptProtectedRecord(
  ownerUserId: string,
  recordId: string,
  recordType: ProtectedRecordType,
  ciphertext: string,
): ProtectedRecordPayload {
  if (!isAppDataEnvelope(ciphertext)) throw new Error("Protected record encryption is unavailable");
  try {
    const decrypted = decryptAppData(ciphertext, recordContext(ownerUserId, recordId, recordType));
    const value: unknown = JSON.parse(decrypted.plaintext);
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new Error("Protected record encryption is unavailable");
    }
    return value as ProtectedRecordPayload;
  } catch {
    throw new Error("Protected record encryption is unavailable");
  }
}

export function protectedRecordSummary(
  recordType: ProtectedRecordType,
  payload: ProtectedRecordPayload,
): Omit<ProtectedRecordPayload, "password" | "sessionState" | "content"> {
  const common = { label: payload.label };
  if (recordType === "credential" || recordType === "browser_session") {
    return { ...common, siteOrigin: payload.siteOrigin };
  }
  return {
    ...common,
    title: payload.title,
    sourceUrl: payload.sourceUrl,
    capturedAt: payload.capturedAt,
    author: payload.author,
  };
}
