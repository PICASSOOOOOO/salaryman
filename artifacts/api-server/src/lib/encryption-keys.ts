import { createHmac } from "crypto";

/**
 * Keys for app-layer encryption of stored secrets.
 *
 * A configured helper key takes precedence. If it is absent, callers keep using
 * the existing APP_DATA_ENCRYPTION_KEYRING format so Render deployments do not
 * need new secrets to remain compatible. SESSION_SECRET is read-only legacy
 * decryption support and is never used for new encryption.
 */
export const ENCRYPTION_KEY_ENV = {
  bot: "BOT_ENCRYPTION_KEY",
  orgRecords: "ORG_RECORDS_ENCRYPTION_KEY",
  socialCredentials: "SOCIAL_CREDENTIALS_ENCRYPTION_KEY",
} as const;

export type EncryptionKeyEnv = (typeof ENCRYPTION_KEY_ENV)[keyof typeof ENCRYPTION_KEY_ENV];

export interface DecryptionKey {
  key: Buffer;
  /** True for the SESSION_SECRET-derived key kept only to read old data. */
  legacy: boolean;
}

export class MissingEncryptionKeyError extends Error {
  constructor(readonly envName: EncryptionKeyEnv) {
    super(`${envName} must be set: it is required to encrypt and decrypt stored credentials`);
    this.name = "MissingEncryptionKeyError";
  }
}

// HMAC-SHA256 with a per-helper label, unchanged from the original helpers so
// data already encrypted under a configured key keeps decrypting.
function deriveKey(secret: string, label: string): Buffer {
  return createHmac("sha256", label).update(secret).digest();
}

function configuredSecret(envName: EncryptionKeyEnv): string | undefined {
  const value = process.env[envName];
  return value && value.trim() ? value : undefined;
}

export function hasDedicatedEncryptionKey(envName: EncryptionKeyEnv): boolean {
  return configuredSecret(envName) !== undefined;
}

/** The helper's dedicated key. Callers must use app-data crypto when absent. */
export function requireEncryptionKey(envName: EncryptionKeyEnv, label: string): Buffer {
  const secret = configuredSecret(envName);
  if (!secret) throw new MissingEncryptionKeyError(envName);
  return deriveKey(secret, label);
}

/**
 * Keys to try when decrypting dedicated-format data. The legacy SESSION_SECRET
 * key is included only to read older ciphertext. App-data envelopes are handled
 * by app-data crypto and retain key IDs for rotation.
 */
export function decryptionKeys(envName: EncryptionKeyEnv, label: string): DecryptionKey[] {
  const ownSecret = configuredSecret(envName);
  const keys: DecryptionKey[] = ownSecret
    ? [{ key: deriveKey(ownSecret, label), legacy: false }]
    : [];
  const legacySecret = process.env.SESSION_SECRET;
  if (legacySecret && legacySecret !== ownSecret) {
    keys.push({ key: deriveKey(legacySecret, label), legacy: true });
  }
  if (keys.length === 0 && !process.env.APP_DATA_ENCRYPTION_KEYRING?.trim()) {
    throw new MissingEncryptionKeyError(envName);
  }
  return keys;
}

/** Helpers missing a dedicated key and the existing app-data keyring fallback. */
export function missingEncryptionKeys(): EncryptionKeyEnv[] {
  if (process.env.APP_DATA_ENCRYPTION_KEYRING?.trim()) return [];
  return Object.values(ENCRYPTION_KEY_ENV).filter((envName) => !configuredSecret(envName));
}
