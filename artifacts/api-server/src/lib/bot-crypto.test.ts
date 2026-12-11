import { createCipheriv, createHmac, randomBytes } from "crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  BOT_CIPHERTEXT_VERSION,
  decryptCredentials,
  decryptCredentialsWithStatus,
  encryptCredentials,
} from "./bot-crypto";

// Exactly what bot-crypto wrote before v24.7: unversioned "iv:tag:data" hex,
// 16-byte IV, key = HMAC-SHA256("bot-credentials", secret).
function legacyEncrypt(plaintext: string, secret: string): string {
  const key = createHmac("sha256", "bot-credentials").update(secret).digest();
  const iv = randomBytes(16);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const data = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [iv.toString("hex"), cipher.getAuthTag().toString("hex"), data.toString("hex")].join(":");
}

beforeEach(() => {
  vi.stubEnv("BOT_ENCRYPTION_KEY", "bot-test-dedicated-key");
  vi.stubEnv("SESSION_SECRET", "bot-test-session-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("bot credential encryption", () => {
  it("writes a versioned ciphertext that round-trips", () => {
    const stored = encryptCredentials('{"apiKey":"private-value"}');
    expect(stored.startsWith(`${BOT_CIPHERTEXT_VERSION}:`)).toBe(true);
    expect(stored.split(":")).toHaveLength(4);
    expect(stored).not.toContain("private-value");
    expect(decryptCredentialsWithStatus(stored)).toEqual({
      plaintext: '{"apiKey":"private-value"}',
      needsReencryption: false,
    });
  });

  it("never encrypts with SESSION_SECRET", () => {
    vi.stubEnv("BOT_ENCRYPTION_KEY", "");
    expect(() => encryptCredentials("secret")).toThrow(/BOT_ENCRYPTION_KEY must be set/);
  });

  it("requires its own key to decrypt, even for legacy data", () => {
    const legacy = legacyEncrypt("secret", "bot-test-session-secret");
    vi.stubEnv("BOT_ENCRYPTION_KEY", "");
    expect(() => decryptCredentials(legacy)).toThrow(/BOT_ENCRYPTION_KEY must be set/);
  });

  it("reads unversioned data written with the dedicated key and flags it for re-encryption", () => {
    const legacy = legacyEncrypt("token-1", "bot-test-dedicated-key");
    expect(decryptCredentialsWithStatus(legacy)).toEqual({ plaintext: "token-1", needsReencryption: true });
  });

  it("reads data written with the old SESSION_SECRET fallback and flags it for re-encryption", () => {
    const legacy = legacyEncrypt("token-2", "bot-test-session-secret");
    expect(decryptCredentialsWithStatus(legacy)).toEqual({ plaintext: "token-2", needsReencryption: true });
  });

  it("re-encrypting legacy data produces current-format data", () => {
    const legacy = legacyEncrypt("token-3", "bot-test-session-secret");
    const { plaintext } = decryptCredentialsWithStatus(legacy);
    const current = encryptCredentials(plaintext);
    vi.stubEnv("SESSION_SECRET", "");
    expect(decryptCredentialsWithStatus(current)).toEqual({ plaintext: "token-3", needsReencryption: false });
  });

  it("does not decrypt versioned data with the legacy key", () => {
    const stored = encryptCredentials("token-4");
    vi.stubEnv("BOT_ENCRYPTION_KEY", "a-different-key");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    // Same behaviour as before: undecryptable values come back unchanged.
    expect(decryptCredentials(stored)).toBe(stored);
  });

  it("returns tampered ciphertext unchanged instead of a wrong plaintext", () => {
    const stored = encryptCredentials("token-5");
    const last = stored.slice(-1) === "0" ? "1" : "0";
    const tampered = `${stored.slice(0, -1)}${last}`;
    vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(decryptCredentials(tampered)).toBe(tampered);
  });

  it("passes legacy plaintext through and flags it for encryption", () => {
    expect(decryptCredentialsWithStatus("plain-api-key")).toEqual({
      plaintext: "plain-api-key",
      needsReencryption: true,
    });
    expect(decryptCredentialsWithStatus("https://example.com:8080/path")).toEqual({
      plaintext: "https://example.com:8080/path",
      needsReencryption: true,
    });
  });
});
