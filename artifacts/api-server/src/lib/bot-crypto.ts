import { createCipheriv, createDecipheriv, randomBytes, createHmac } from "crypto";
import { ENCRYPTION_KEY_ENV, decryptionKeys, requireEncryptionKey } from "./encryption-keys";

const ALGORITHM = "aes-256-gcm";
const KEY_LABEL = "bot-credentials";
// Stored format: "v1:<iv hex>:<tag hex>:<ciphertext hex>". The version marker
// lets the algorithm or key change later without guessing the format.
// Unversioned "<iv>:<tag>:<ciphertext>" values written before v24.7 still decrypt.
export const BOT_CIPHERTEXT_VERSION = "v1";

const HEX = /^[0-9a-f]+$/i;

function encryptionKey(): Buffer {
  return requireEncryptionKey(ENCRYPTION_KEY_ENV.bot, KEY_LABEL);
}

export function encryptCredentials(plaintext: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALGORITHM, encryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return [BOT_CIPHERTEXT_VERSION, iv.toString("hex"), authTag.toString("hex"), encrypted.toString("hex")].join(":");
}

function parseCiphertext(value: string): { versioned: boolean; iv: Buffer; tag: Buffer; data: Buffer } | null {
  const parts = value.split(":");
  let versioned = false;
  if (parts.length === 4 && parts[0] === BOT_CIPHERTEXT_VERSION) {
    parts.shift();
    versioned = true;
  }
  if (parts.length !== 3 || !parts.every((part) => HEX.test(part))) return null;
  const [iv, tag, data] = parts.map((part) => Buffer.from(part, "hex"));
  return { versioned, iv, tag, data };
}

export interface DecryptedCredentials {
  plaintext: string;
  /**
   * True when the stored value should be re-encrypted with encryptCredentials:
   * it is unversioned, was encrypted with the legacy SESSION_SECRET key, or is
   * not encrypted at all.
   */
  needsReencryption: boolean;
}

/**
 * Decrypts a stored credential. Values that are not in an encrypted format are
 * treated as legacy plaintext and returned unchanged. Throws if
 * BOT_ENCRYPTION_KEY is not set.
 */
export function decryptCredentialsWithStatus(ciphertext: string): DecryptedCredentials {
  const keys = decryptionKeys(ENCRYPTION_KEY_ENV.bot, KEY_LABEL);
  const parsed = parseCiphertext(ciphertext);
  if (!parsed) return { plaintext: ciphertext, needsReencryption: ciphertext.length > 0 };

  for (const { key, legacy } of keys) {
    try {
      const decipher = createDecipheriv(ALGORITHM, key, parsed.iv);
      decipher.setAuthTag(parsed.tag);
      const plaintext = Buffer.concat([decipher.update(parsed.data), decipher.final()]).toString("utf8");
      return { plaintext, needsReencryption: legacy || !parsed.versioned };
    } catch {
      // Wrong key or tampered data: try the next key.
    }
  }
  // Kept from the original helper: a value no key can decrypt is returned
  // unchanged rather than throwing, so callers behave as before.
  console.warn("[bot-crypto] stored credential could not be decrypted with any configured key");
  return { plaintext: ciphertext, needsReencryption: false };
}

export function decryptCredentials(ciphertext: string): string {
  return decryptCredentialsWithStatus(ciphertext).plaintext;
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
  const computed = createHmac("sha1", authToken).update(data).digest("base64");
  return computed === signature;
}
