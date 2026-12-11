import { createCipheriv, createDecipheriv, randomBytes } from "crypto";
import { ENCRYPTION_KEY_ENV, decryptionKeys, requireEncryptionKey } from "./encryption-keys";

const ALGORITHM = "aes-256-gcm";
const FORMAT_VERSION = "v1";
const KEY_LABEL = "org-protected-records-v1";

function getEncryptionKey(): Buffer {
  return requireEncryptionKey(ENCRYPTION_KEY_ENV.orgRecords, KEY_LABEL);
}

function additionalData(orgId: number): Buffer {
  return Buffer.from(`org:${orgId}`, "utf8");
}

export function encryptProtectedRecord(value: string, orgId: number): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, getEncryptionKey(), iv);
  cipher.setAAD(additionalData(orgId));
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [FORMAT_VERSION, iv.toString("base64url"), tag.toString("base64url"), encrypted.toString("base64url")].join(":");
}

/**
 * Decrypts a protected record. needsReencryption is true when it was encrypted
 * with the legacy SESSION_SECRET key and should be written again with
 * encryptProtectedRecord. Throws for malformed or tampered payloads, a wrong
 * organization, or a missing ORG_RECORDS_ENCRYPTION_KEY.
 */
export function decryptProtectedRecordWithStatus(
  payload: string,
  orgId: number,
): { value: string; needsReencryption: boolean } {
  const keys = decryptionKeys(ENCRYPTION_KEY_ENV.orgRecords, KEY_LABEL);
  const [version, ivRaw, tagRaw, encryptedRaw, ...rest] = payload.split(":");
  if (version !== FORMAT_VERSION || !ivRaw || !tagRaw || !encryptedRaw || rest.length > 0) {
    throw new Error("Protected record has an invalid encrypted format");
  }

  let lastError: unknown;
  for (const { key, legacy } of keys) {
    try {
      const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivRaw, "base64url"));
      decipher.setAAD(additionalData(orgId));
      decipher.setAuthTag(Buffer.from(tagRaw, "base64url"));
      const value = Buffer.concat([
        decipher.update(Buffer.from(encryptedRaw, "base64url")),
        decipher.final(),
      ]).toString("utf8");
      return { value, needsReencryption: legacy };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError;
}

export function decryptProtectedRecord(payload: string, orgId: number): string {
  return decryptProtectedRecordWithStatus(payload, orgId).value;
}

export function maskProtectedRecord(value: string): string {
  const characters = Array.from(value);
  if (characters.length <= 4) return "••••";
  return `${"•".repeat(Math.min(8, characters.length - 4))}${characters.slice(-4).join("")}`;
}