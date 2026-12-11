import { createHmac } from "crypto";

/**
 * Keys for app-layer encryption of stored secrets.
 *
 * Each helper has its own required key. Before v24.7 every helper fell back to
 * SESSION_SECRET when its own key was missing, so one leaked secret exposed
 * sessions and every stored credential. SESSION_SECRET is now only used as a
 * read-only legacy key: data written under it still decrypts, and callers are
 * told it needs re-encrypting under the helper's own key. New data is never
 * encrypted with it.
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

/** The helper's own key. Throws if it is not configured; never falls back. */
export function requireEncryptionKey(envName: EncryptionKeyEnv, label: string): Buffer {
  const secret = configuredSecret(envName);
  if (!secret) throw new MissingEncryptionKeyError(envName);
  return deriveKey(secret, label);
}

/**
 * Keys to try when decrypting, current key first. The legacy SESSION_SECRET
 * key is included only when SESSION_SECRET is set and differs from the
 * helper's own key. The helper's own key is still required.
 */
export function decryptionKeys(envName: EncryptionKeyEnv, label: string): DecryptionKey[] {
  const keys: DecryptionKey[] = [{ key: requireEncryptionKey(envName, label), legacy: false }];
  const legacySecret = process.env.SESSION_SECRET;
  if (legacySecret && legacySecret !== configuredSecret(envName)) {
    keys.push({ key: deriveKey(legacySecret, label), legacy: true });
  }
  return keys;
}

/** Encryption keys that are not configured, for a startup warning. */
export function missingEncryptionKeys(): EncryptionKeyEnv[] {
  return Object.values(ENCRYPTION_KEY_ENV).filter((envName) => !configuredSecret(envName));
}
