import { createCipheriv, createDecipheriv, randomBytes } from "crypto";
import { decryptAppData, encryptAppData, isAppDataEnvelope } from "./app-data-crypto";
import { decryptionKeys, hasDedicatedEncryptionKey, ENCRYPTION_KEY_ENV, requireEncryptionKey } from "./encryption-keys";

const ALGORITHM = "aes-256-gcm";
const LEGACY_FORMAT_VERSION = "v1";

function additionalData(orgId: number): Buffer {
  return Buffer.from(`org:${orgId}`, "utf8");
}

export function encryptProtectedRecord(value: string, orgId: number): string {
  if (!hasDedicatedEncryptionKey(ENCRYPTION_KEY_ENV.orgRecords)) {
    return encryptAppData(value, `org-protected-record:${orgId}`);
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv(
    ALGORITHM,
    requireEncryptionKey(ENCRYPTION_KEY_ENV.orgRecords, "org-protected-records-v1"),
    iv,
  );
  cipher.setAAD(additionalData(orgId));
  const encrypted = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [
    LEGACY_FORMAT_VERSION,
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    encrypted.toString("base64url"),
  ].join(":");
}

export function decryptProtectedRecord(payload: string, orgId: number): string {
  return decryptProtectedRecordWithStatus(payload, orgId).value;
}

export function decryptProtectedRecordWithStatus(
  payload: string,
  orgId: number,
): { value: string; needsReencryption: boolean } {
  if (payload.startsWith("app:")) {
    if (!isAppDataEnvelope(payload)) {
      throw new Error("Protected record has an invalid encrypted format");
    }
    try {
      const decrypted = decryptAppData(payload, `org-protected-record:${orgId}`);
      return { value: decrypted.plaintext, needsReencryption: decrypted.needsReEncryption };
    } catch {
      throw new Error("Protected record could not be decrypted");
    }
  }

  const [version, ivRaw, tagRaw, encryptedRaw, ...rest] = payload.split(":");
  if (version !== LEGACY_FORMAT_VERSION || !ivRaw || !tagRaw || !encryptedRaw || rest.length > 0) {
    throw new Error("Protected record has an invalid encrypted format");
  }

  let lastError: unknown;
  for (const { key, legacy } of decryptionKeys(ENCRYPTION_KEY_ENV.orgRecords, "org-protected-records-v1")) {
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
  throw lastError ?? new Error("Protected record could not be decrypted");
}

export function maskProtectedRecord(value: string): string {
  const characters = Array.from(value);
  if (characters.length <= 4) return "••••";
  return `${"•".repeat(Math.min(8, characters.length - 4))}${characters.slice(-4).join("")}`;
}