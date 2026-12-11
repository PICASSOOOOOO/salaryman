import { createCipheriv, createDecipheriv, randomBytes } from "crypto";
import { ENCRYPTION_KEY_ENV, decryptionKeys, requireEncryptionKey } from "./encryption-keys";

const VERSION = "v1";
const KEY_LABEL = "salaryman-social-credentials-v1";
const MARKER = "__socialCredentials";
type CredentialEnvelope = Record<string, string> & {
  __socialCredentials: string;
  iv: string;
  tag: string;
  data: string;
};

function getKey(): Buffer {
  return requireEncryptionKey(ENCRYPTION_KEY_ENV.socialCredentials, KEY_LABEL);
}

function getAad(userId: string, provider: string): Buffer {
  return Buffer.from(`social:${VERSION}:${userId}:${provider}`, "utf8");
}

export function encryptSocialCredentials(
  credentials: Record<string, string>,
  userId: string,
  provider: string,
): Record<string, string> {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getKey(), iv);
  cipher.setAAD(getAad(userId, provider));
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(credentials), "utf8"),
    cipher.final(),
  ]);
  return {
    [MARKER]: VERSION,
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
    data: encrypted.toString("base64url"),
  };
}

export function decryptSocialCredentials(
  stored: Record<string, string> | null | undefined,
  userId: string,
  provider: string,
): { credentials: Record<string, string>; needsEncryption: boolean } {
  if (!stored || typeof stored !== "object" || Array.isArray(stored)) {
    return { credentials: {}, needsEncryption: false };
  }
  const envelope = stored as Partial<CredentialEnvelope>;
  if (envelope[MARKER] !== VERSION) {
    // Existing connections predate app-layer encryption. They remain usable and
    // are re-encrypted on their next live publish or credential update.
    return { credentials: stored, needsEncryption: Object.keys(stored).length > 0 };
  }
  if (!envelope.iv || !envelope.tag || !envelope.data) {
    throw new Error("Social credentials have an invalid encrypted format");
  }

  // Data encrypted with the legacy SESSION_SECRET key still decrypts, and is
  // flagged needsEncryption so callers re-save it under the dedicated key.
  let plaintext: string | undefined;
  let usedLegacyKey = false;
  let lastError: unknown;
  for (const { key, legacy } of decryptionKeys(ENCRYPTION_KEY_ENV.socialCredentials, KEY_LABEL)) {
    try {
      const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(envelope.iv, "base64url"));
      decipher.setAAD(getAad(userId, provider));
      decipher.setAuthTag(Buffer.from(envelope.tag, "base64url"));
      plaintext = Buffer.concat([
        decipher.update(Buffer.from(envelope.data, "base64url")),
        decipher.final(),
      ]).toString("utf8");
      usedLegacyKey = legacy;
      break;
    } catch (error) {
      lastError = error;
    }
  }
  if (plaintext === undefined) throw lastError;
  const parsed: unknown = JSON.parse(plaintext);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Social credentials have an invalid payload");
  }
  return { credentials: parsed as Record<string, string>, needsEncryption: usedLegacyKey };
}
