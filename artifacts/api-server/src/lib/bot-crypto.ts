import { createCipheriv, createDecipheriv, randomBytes, createHmac, timingSafeEqual } from "crypto";
import { decryptAppData, encryptAppData, isAppDataEnvelope } from "./app-data-crypto";
import { decryptionKeys, hasDedicatedEncryptionKey, ENCRYPTION_KEY_ENV, requireEncryptionKey } from "./encryption-keys";

const ALGORITHM = "aes-256-gcm";
export const BOT_CIPHERTEXT_VERSION = "v1";
let warnedAboutLegacyPlaintext = false;

export type CredentialStorageFormat = "app-v2" | "legacy-encrypted" | "legacy-plaintext";

export interface DecryptedCredential {
  plaintext: string;
  format: CredentialStorageFormat;
  needsReEncryption: boolean;
}

export function encryptCredentials(plaintext: string): string {
  if (!hasDedicatedEncryptionKey(ENCRYPTION_KEY_ENV.bot)) {
    return encryptAppData(plaintext, "integration-credentials");
  }
  const iv = randomBytes(12);
  const cipher = createCipheriv(
    ALGORITHM,
    requireEncryptionKey(ENCRYPTION_KEY_ENV.bot, "bot-credentials"),
    iv,
  );
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [BOT_CIPHERTEXT_VERSION, iv.toString("hex"), cipher.getAuthTag().toString("hex"), encrypted.toString("hex")].join(":");
}

export function decryptCredentials(ciphertext: string): string {
  const decoded = decryptCredentialsWithMetadata(ciphertext);
  if (decoded.format === "legacy-plaintext" && !warnedAboutLegacyPlaintext) {
    warnedAboutLegacyPlaintext = true;
    console.warn(
      "[credential-crypto] Legacy plaintext credentials are still being read; replace or migrate them to encrypted storage.",
    );
  }
  return decoded.plaintext;
}

export function decryptCredentialsWithStatus(ciphertext: string): { plaintext: string; needsReencryption: boolean } {
  const decoded = decryptCredentialsWithMetadata(ciphertext);
  return { plaintext: decoded.plaintext, needsReencryption: decoded.needsReEncryption };
}

/**
 * Read a credential and expose whether the value needs a write-back migration.
 * Callers must persist encryptCredentials(result.plaintext) when
 * needsReEncryption is true; the returned metadata never contains secret text.
 */
export function decryptCredentialsWithMetadata(ciphertext: string): DecryptedCredential {
  const parts = ciphertext.split(":");
  if (ciphertext.startsWith("app:")) {
    if (!isAppDataEnvelope(ciphertext)) throw new Error("Invalid encrypted credential format");
    const decrypted = decryptAppData(ciphertext, "integration-credentials");
    return {
      plaintext: decrypted.plaintext,
      format: "app-v2",
      needsReEncryption: decrypted.needsReEncryption,
    };
  }

  const looksLikeAppEnvelope =
    parts.length === 6
    && parts[1] === "v2"
    && /^[A-Za-z0-9_-]{1,32}$/.test(parts[2])
    && /^[A-Za-z0-9_-]{16}$/.test(parts[3])
    && /^[A-Za-z0-9_-]{22}$/.test(parts[4]);
  if (looksLikeAppEnvelope) throw new Error("Invalid encrypted credential format");

  if (parts[0] === "v1") {
    if (parts.length !== 4) {
      throw new Error("Invalid encrypted credential format");
    }
    if (/^[0-9a-f]{24}$/i.test(parts[1]) && /^[0-9a-f]{32}$/i.test(parts[2]) && /^(?:[0-9a-f]{2})*$/i.test(parts[3])) {
      return {
        ...decryptEnvelope(parts[1], parts[2], parts[3], "hex", 12, true),
        format: "legacy-encrypted",
      };
    }
    if (
      !/^[A-Za-z0-9_-]{16}$/.test(parts[1])
      || !/^[A-Za-z0-9_-]{22}$/.test(parts[2])
      || !/^[A-Za-z0-9_-]*$/.test(parts[3])
    ) throw new Error("Invalid encrypted credential format");
    return {
      ...decryptEnvelope(parts[1], parts[2], parts[3], "base64url", 12, false),
      format: "legacy-encrypted",
    };
  }
  if (/^v\d+$/i.test(parts[0])) {
    throw new Error("Unsupported encrypted credential version");
  }

  const looksLikeVersionedEnvelope =
    parts.length === 4
    && parts[1].length >= 12 && parts[1].length <= 24
    && parts[2].length >= 18 && parts[2].length <= 26;
  if (looksLikeVersionedEnvelope) {
    if (
      parts.length !== 4
      || !/^[A-Za-z0-9_-]{16}$/.test(parts[1])
      || !/^[A-Za-z0-9_-]{22}$/.test(parts[2])
      || !/^[A-Za-z0-9_-]*$/.test(parts[3])
    ) {
      throw new Error("Invalid encrypted credential format");
    }
    return {
      ...decryptEnvelope(parts[1], parts[2], parts[3], "base64url", 12, false),
      format: "legacy-encrypted",
    };
  }

  // Historical encrypted values use two 32-character hex fields followed by
  // the ciphertext. Keep reading valid legacy rows, but never return a
  // recognizable, malformed or tampered envelope as if it were plaintext.
  const looksLikeLegacyEnvelope =
    parts.length === 3
    && parts[0].length >= 24 && parts[0].length <= 40
    && parts[1].length >= 24 && parts[1].length <= 40;
  if (looksLikeLegacyEnvelope) {
    if (
      !/^[0-9a-f]{32}$/i.test(parts[0])
      || !/^[0-9a-f]{32}$/i.test(parts[1])
      || !/^(?:[0-9a-f]{2})*$/i.test(parts[2])
    ) {
      throw new Error("Invalid legacy encrypted credential format");
    }
    return {
      ...decryptEnvelope(parts[0], parts[1], parts[2], "hex", 16, false),
      format: "legacy-encrypted",
    };
  }
  return {
    plaintext: ciphertext,
    format: "legacy-plaintext",
    needsReEncryption: Boolean(ciphertext),
  };
}

function decryptEnvelope(
  ivValue: string,
  tagValue: string,
  encryptedValue: string,
  encoding: "hex" | "base64url",
  expectedIvLength: number,
  versioned: boolean,
): { plaintext: string; needsReEncryption: boolean } {
  const decode = (value: string) => {
    const decoded = Buffer.from(value, encoding);
    if (encoding === "base64url" && decoded.toString("base64url") !== value) {
      throw new Error("Invalid encrypted credential encoding");
    }
    return decoded;
  };
  const iv = decode(ivValue);
  const authTag = decode(tagValue);
  const encrypted = decode(encryptedValue);
  if (iv.length !== expectedIvLength || authTag.length !== 16) {
    throw new Error("Invalid encrypted credential format");
  }
  let lastError: unknown;
  for (const { key, legacy } of decryptionKeys(ENCRYPTION_KEY_ENV.bot, "bot-credentials")) {
    try {
      const decipher = createDecipheriv(ALGORITHM, key, iv);
      decipher.setAuthTag(authTag);
      return {
        plaintext: Buffer.concat([decipher.update(encrypted), decipher.final()]).toString("utf8"),
        needsReEncryption: legacy || !versioned,
      };
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError ?? new Error("Stored credential could not be decrypted");
}

export function generateWebhookSecret(): string {
  return randomBytes(32).toString("hex");
}

export function verifyTelegramWebhook(secretToken: string | undefined, expectedSecret: string): boolean {
  if (!secretToken || !expectedSecret) return false;
  return secretToken === expectedSecret;
}

export function verifyTwilioSignature(
  signature: string | undefined,
  url: string,
  params: Record<string, string>,
  authToken: string
): boolean {
  if (!signature || !authToken) return false;
  const sortedKeys = Object.keys(params).sort();
  let data = url;
  for (const key of sortedKeys) {
    data += key + params[key];
  }
  // Twilio requires HMAC-SHA1 for its webhook signature protocol. Keep this
  // algorithm only at this provider boundary; compare the result in constant time.
  const computed = createHmac("sha1", authToken).update(data).digest("base64");
  if (signature.length !== computed.length) return false;
  const received = Buffer.from(signature, "ascii");
  const expected = Buffer.from(computed, "ascii");
  return received.length === expected.length && timingSafeEqual(received, expected);
}
