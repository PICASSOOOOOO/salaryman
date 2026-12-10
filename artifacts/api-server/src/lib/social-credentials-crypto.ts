import { createCipheriv, createDecipheriv, createHmac, randomBytes } from "crypto";
import { decryptAppData, encryptAppData, isAppDataEnvelope } from "./app-data-crypto";

const LEGACY_VERSION = "v1";
const CURRENT_VERSION = "v2";
const MARKER = "__socialCredentials";
type CredentialEnvelope = Record<string, string> & {
  __socialCredentials: string;
  iv?: string;
  tag?: string;
  data?: string;
};

function getLegacyKey(): Buffer {
  const secret = process.env.SOCIAL_CREDENTIALS_ENCRYPTION_KEY || process.env.SESSION_SECRET;
  if (!secret) {
    throw new Error("SOCIAL_CREDENTIALS_ENCRYPTION_KEY or SESSION_SECRET must be configured");
  }
  return createHmac("sha256", "salaryman-social-credentials-v1").update(secret).digest();
}

function getLegacyAad(userId: string, provider: string): Buffer {
  return Buffer.from(`social:${LEGACY_VERSION}:${userId}:${provider}`, "utf8");
}

function getContext(userId: string, provider: string): string {
  return `social-credentials:${userId}:${provider}`;
}

export function encryptSocialCredentials(
  credentials: Record<string, string>,
  userId: string,
  provider: string,
): Record<string, string> {
  return {
    [MARKER]: CURRENT_VERSION,
    data: encryptAppData(JSON.stringify(credentials), getContext(userId, provider)),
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
  if (envelope[MARKER] === CURRENT_VERSION) {
    if (!envelope.data || !isAppDataEnvelope(envelope.data)) {
      throw new Error("Social credentials have an invalid encrypted format");
    }
    const decrypted = decryptAppData(envelope.data, getContext(userId, provider));
    const parsed: unknown = JSON.parse(decrypted.plaintext);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Social credentials have an invalid payload");
    }
    return {
      credentials: parsed as Record<string, string>,
      needsEncryption: decrypted.needsReEncryption,
    };
  }

  if (envelope[MARKER] === undefined) {
    // Existing connections predate app-layer encryption. They remain usable and
    // are re-encrypted on their next live publish or credential update.
    return { credentials: stored, needsEncryption: Object.keys(stored).length > 0 };
  }
  if (
    envelope[MARKER] !== LEGACY_VERSION
    || !envelope.iv
    || !envelope.tag
    || !envelope.data
  ) {
    throw new Error("Social credentials have an invalid encrypted format");
  }

  const decipher = createDecipheriv("aes-256-gcm", getLegacyKey(), Buffer.from(envelope.iv, "base64url"));
  decipher.setAAD(getLegacyAad(userId, provider));
  decipher.setAuthTag(Buffer.from(envelope.tag, "base64url"));
  const plaintext = Buffer.concat([
    decipher.update(Buffer.from(envelope.data, "base64url")),
    decipher.final(),
  ]).toString("utf8");
  const parsed: unknown = JSON.parse(plaintext);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Social credentials have an invalid payload");
  }
  return { credentials: parsed as Record<string, string>, needsEncryption: true };
}
