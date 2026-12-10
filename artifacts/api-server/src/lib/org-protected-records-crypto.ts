import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "crypto";
import { decryptAppData, encryptAppData, isAppDataEnvelope } from "./app-data-crypto";

const ALGORITHM = "aes-256-gcm";
const LEGACY_FORMAT_VERSION = "v1";

function getLegacyEncryptionKey(): Buffer {
  const secret = process.env.ORG_RECORDS_ENCRYPTION_KEY || process.env.SESSION_SECRET;
  if (!secret) {
    throw new Error("ORG_RECORDS_ENCRYPTION_KEY or SESSION_SECRET must be configured");
  }
  return createHmac("sha256", "org-protected-records-v1").update(secret).digest();
}

function additionalData(orgId: number): Buffer {
  return Buffer.from(`org:${orgId}`, "utf8");
}

export function encryptProtectedRecord(value: string, orgId: number): string {
  return encryptAppData(value, `org-protected-record:${orgId}`);
}

export function decryptProtectedRecord(payload: string, orgId: number): string {
  if (payload.startsWith("app:")) {
    if (!isAppDataEnvelope(payload)) {
      throw new Error("Protected record has an invalid encrypted format");
    }
    try {
      return decryptAppData(payload, `org-protected-record:${orgId}`).plaintext;
    } catch {
      throw new Error("Protected record could not be decrypted");
    }
  }

  const [version, ivRaw, tagRaw, encryptedRaw, ...rest] = payload.split(":");
  if (version !== LEGACY_FORMAT_VERSION || !ivRaw || !tagRaw || !encryptedRaw || rest.length > 0) {
    throw new Error("Protected record has an invalid encrypted format");
  }

  const decipher = createDecipheriv(ALGORITHM, getLegacyEncryptionKey(), Buffer.from(ivRaw, "base64url"));
  decipher.setAAD(additionalData(orgId));
  decipher.setAuthTag(Buffer.from(tagRaw, "base64url"));
  return Buffer.concat([
    decipher.update(Buffer.from(encryptedRaw, "base64url")),
    decipher.final(),
  ]).toString("utf8");
}

export function maskProtectedRecord(value: string): string {
  const characters = Array.from(value);
  if (characters.length <= 4) return "••••";
  return `${"•".repeat(Math.min(8, characters.length - 4))}${characters.slice(-4).join("")}`;
}