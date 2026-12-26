import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MissingEncryptionKeyError,
  assertEncryptionReady,
  decryptionKeys,
  missingEncryptionKeys,
  requireEncryptionKey,
} from "./encryption-keys";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("encryption keys", () => {
  it("never falls back to SESSION_SECRET, to encrypt or to decrypt", () => {
    vi.stubEnv("APP_DATA_ENCRYPTION_KEYRING", "");
    vi.stubEnv("SESSION_SECRET", "session-secret");
    vi.stubEnv("BOT_ENCRYPTION_KEY", "");
    expect(() => requireEncryptionKey("BOT_ENCRYPTION_KEY", "label")).toThrow(MissingEncryptionKeyError);
    expect(() => requireEncryptionKey("BOT_ENCRYPTION_KEY", "label")).toThrow(/BOT_ENCRYPTION_KEY must be set/);
    expect(() => decryptionKeys("BOT_ENCRYPTION_KEY", "label")).toThrow(MissingEncryptionKeyError);
  });

  it("treats a whitespace-only key as missing", () => {
    vi.stubEnv("APP_DATA_ENCRYPTION_KEYRING", "");
    vi.stubEnv("ORG_RECORDS_ENCRYPTION_KEY", "   ");
    expect(() => requireEncryptionKey("ORG_RECORDS_ENCRYPTION_KEY", "label")).toThrow(MissingEncryptionKeyError);
  });

  it("derives different keys for different helpers from the same secret", () => {
    vi.stubEnv("BOT_ENCRYPTION_KEY", "same-secret");
    expect(requireEncryptionKey("BOT_ENCRYPTION_KEY", "a").equals(requireEncryptionKey("BOT_ENCRYPTION_KEY", "b"))).toBe(false);
  });

  it("decrypts with the dedicated key only, even when SESSION_SECRET is set", () => {
    vi.stubEnv("APP_DATA_ENCRYPTION_KEYRING", "");
    vi.stubEnv("BOT_ENCRYPTION_KEY", "dedicated");
    vi.stubEnv("SESSION_SECRET", "session-secret");
    const keys = decryptionKeys("BOT_ENCRYPTION_KEY", "label");
    expect(keys.map((k) => k.legacy)).toEqual([false]);
    expect(keys[0].key.equals(requireEncryptionKey("BOT_ENCRYPTION_KEY", "label"))).toBe(true);
  });

  it("lists missing keys for the startup warning", () => {
    vi.stubEnv("APP_DATA_ENCRYPTION_KEYRING", "");
    vi.stubEnv("BOT_ENCRYPTION_KEY", "set");
    vi.stubEnv("ORG_RECORDS_ENCRYPTION_KEY", "");
    vi.stubEnv("SOCIAL_CREDENTIALS_ENCRYPTION_KEY", "set");
    expect(missingEncryptionKeys()).toEqual(["ORG_RECORDS_ENCRYPTION_KEY"]);
  });

  it("allows the existing app-data keyring to cover missing helper-specific keys", () => {
    vi.stubEnv("APP_DATA_ENCRYPTION_KEYRING", JSON.stringify({ k1: "test-key" }));
    vi.stubEnv("SESSION_SECRET", "");
    vi.stubEnv("BOT_ENCRYPTION_KEY", "");
    vi.stubEnv("ORG_RECORDS_ENCRYPTION_KEY", "");
    vi.stubEnv("SOCIAL_CREDENTIALS_ENCRYPTION_KEY", "");
    expect(missingEncryptionKeys()).toEqual([]);
    expect(decryptionKeys("BOT_ENCRYPTION_KEY", "label")).toEqual([]);
  });

  it("refuses to start production without a usable key", () => {
    vi.stubEnv("APP_DATA_ENCRYPTION_KEYRING", "");
    vi.stubEnv("BOT_ENCRYPTION_KEY", "");
    vi.stubEnv("ORG_RECORDS_ENCRYPTION_KEY", "");
    vi.stubEnv("SOCIAL_CREDENTIALS_ENCRYPTION_KEY", "");
    expect(() => assertEncryptionReady("production")).toThrow(/Refusing to start/);
    expect(() => assertEncryptionReady("development")).not.toThrow();
    vi.stubEnv("APP_DATA_ENCRYPTION_KEYRING", JSON.stringify({ k1: "too-short" }));
    expect(() => assertEncryptionReady("production")).toThrow();
    vi.stubEnv("APP_DATA_ENCRYPTION_KEYRING", JSON.stringify({ k1: Buffer.alloc(32, 7).toString("base64") }));
    expect(() => assertEncryptionReady("production")).not.toThrow();
  });
});
