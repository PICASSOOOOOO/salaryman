import { afterEach, describe, expect, it, vi } from "vitest";
import {
  MissingEncryptionKeyError,
  decryptionKeys,
  missingEncryptionKeys,
  requireEncryptionKey,
} from "./encryption-keys";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("encryption keys", () => {
  it("requires the helper's own key and never falls back to SESSION_SECRET", () => {
    vi.stubEnv("SESSION_SECRET", "session-secret");
    vi.stubEnv("BOT_ENCRYPTION_KEY", "");
    expect(() => requireEncryptionKey("BOT_ENCRYPTION_KEY", "label")).toThrow(MissingEncryptionKeyError);
    expect(() => requireEncryptionKey("BOT_ENCRYPTION_KEY", "label")).toThrow(/BOT_ENCRYPTION_KEY must be set/);
    expect(() => decryptionKeys("BOT_ENCRYPTION_KEY", "label")).toThrow(MissingEncryptionKeyError);
  });

  it("treats a whitespace-only key as missing", () => {
    vi.stubEnv("ORG_RECORDS_ENCRYPTION_KEY", "   ");
    expect(() => requireEncryptionKey("ORG_RECORDS_ENCRYPTION_KEY", "label")).toThrow(MissingEncryptionKeyError);
  });

  it("derives different keys for different helpers from the same secret", () => {
    vi.stubEnv("BOT_ENCRYPTION_KEY", "same-secret");
    expect(requireEncryptionKey("BOT_ENCRYPTION_KEY", "a").equals(requireEncryptionKey("BOT_ENCRYPTION_KEY", "b"))).toBe(false);
  });

  it("offers the legacy SESSION_SECRET key for decryption only, after the current key", () => {
    vi.stubEnv("BOT_ENCRYPTION_KEY", "dedicated");
    vi.stubEnv("SESSION_SECRET", "session-secret");
    const keys = decryptionKeys("BOT_ENCRYPTION_KEY", "label");
    expect(keys.map((k) => k.legacy)).toEqual([false, true]);
    expect(keys[0].key.equals(requireEncryptionKey("BOT_ENCRYPTION_KEY", "label"))).toBe(true);
  });

  it("skips the legacy key when SESSION_SECRET is unset or equal to the dedicated key", () => {
    vi.stubEnv("BOT_ENCRYPTION_KEY", "dedicated");
    vi.stubEnv("SESSION_SECRET", "");
    expect(decryptionKeys("BOT_ENCRYPTION_KEY", "label")).toHaveLength(1);
    vi.stubEnv("SESSION_SECRET", "dedicated");
    expect(decryptionKeys("BOT_ENCRYPTION_KEY", "label")).toHaveLength(1);
  });

  it("lists missing keys for the startup warning", () => {
    vi.stubEnv("BOT_ENCRYPTION_KEY", "set");
    vi.stubEnv("ORG_RECORDS_ENCRYPTION_KEY", "");
    vi.stubEnv("SOCIAL_CREDENTIALS_ENCRYPTION_KEY", "set");
    expect(missingEncryptionKeys()).toEqual(["ORG_RECORDS_ENCRYPTION_KEY"]);
  });
});
