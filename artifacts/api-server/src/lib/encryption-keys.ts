import { createHmac } from "crypto";
import { validateAppDataKeyring } from "./app-data-crypto";

/**
 * Keys for app-layer encryption of stored secrets.
 *
 * New data is always written with APP_DATA_ENCRYPTION_KEYRING when it is set: its
 * envelope carries a version and a key ID, so keys rotate one at a time
 * (post-quantum plan step 4). A helper's own key is used to write only where no
 * keyring exists; otherwise it only reads older data, which is flagged for
 * re-encryption. SESSION_SECRET is never used to encrypt or decrypt stored data.
 */
export const ENCRYPTION_KEY_ENV = {
  bot: "BOT_ENCRYPTION_KEY",
  orgRecords: "ORG_RECORDS_ENCRYPTION_KEY",
  socialCredentials: "SOCIAL_CREDENTIALS_ENCRYPTION_KEY",
} as const;

export type EncryptionKeyEnv = (typeof ENCRYPTION_KEY_ENV)[keyof typeof ENCRYPTION_KEY_ENV];

export interface DecryptionKey {
  key: Buffer;
  /** True when the data should move to the keyring envelope (it has no key ID). */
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

export function hasAppDataKeyring(): boolean {
  return Boolean(process.env.APP_DATA_ENCRYPTION_KEYRING?.trim());
}

/** Write with the helper's own key only where no keyring is configured. */
export function writesWithDedicatedKey(envName: EncryptionKeyEnv): boolean {
  return !hasAppDataKeyring() && configuredSecret(envName) !== undefined;
}

/** The helper's dedicated key. Callers must use app-data crypto when absent. */
export function requireEncryptionKey(envName: EncryptionKeyEnv, label: string): Buffer {
  const secret = configuredSecret(envName);
  if (!secret) throw new MissingEncryptionKeyError(envName);
  return deriveKey(secret, label);
}

/**
 * Keys to try when decrypting dedicated-format data. Post-quantum plan step 3 is
 * complete: SESSION_SECRET is no longer read here (live held no data in the old
 * format, Dec 18, 2026), so one leaked session secret exposes no stored credential.
 * App-data envelopes are handled by app-data crypto and keep key IDs for rotation.
 */
export function decryptionKeys(envName: EncryptionKeyEnv, label: string): DecryptionKey[] {
  const ownSecret = configuredSecret(envName);
  const keys: DecryptionKey[] = ownSecret
    ? [{ key: deriveKey(ownSecret, label), legacy: hasAppDataKeyring() }]
    : [];
  if (keys.length === 0 && !hasAppDataKeyring()) {
    throw new MissingEncryptionKeyError(envName);
  }
  return keys;
}

/** Helpers missing a dedicated key and the existing app-data keyring fallback. */
export function missingEncryptionKeys(): EncryptionKeyEnv[] {
  if (hasAppDataKeyring()) return [];
  return Object.values(ENCRYPTION_KEY_ENV).filter((envName) => !configuredSecret(envName));
}

/**
 * Post-quantum plan step 3: production refuses to start without a usable key, so
 * stored credentials can never be written or read under a wrong or missing one.
 */
export function assertEncryptionReady(nodeEnv = process.env.NODE_ENV): void {
  if (nodeEnv !== "production") return;
  if (hasAppDataKeyring()) {
    validateAppDataKeyring();
    return;
  }
  const missing = missingEncryptionKeys();
  if (missing.length) {
    throw new Error(`[Security] Refusing to start: set APP_DATA_ENCRYPTION_KEYRING (missing: ${missing.join(", ")})`);
  }
}
