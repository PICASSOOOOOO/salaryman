import { createCipheriv, createHmac, randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  decryptCredentials,
  decryptCredentialsWithMetadata,
  decryptCredentialsWithStatus,
  encryptCredentials,
  verifyTwilioSignature,
} from "./bot-crypto";

const originalSecret = process.env.SESSION_SECRET;
const originalBotKey = process.env.BOT_ENCRYPTION_KEY;
const originalKeyring = process.env.APP_DATA_ENCRYPTION_KEYRING;
const originalActiveKeyId = process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;

beforeEach(() => {
  process.env.SESSION_SECRET = "test-secret-for-bot-credential-encryption";
  process.env.APP_DATA_ENCRYPTION_KEYRING = JSON.stringify({
    k1: Buffer.alloc(32, 11).toString("base64"),
  });
  delete process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;
  delete process.env.BOT_ENCRYPTION_KEY;
});

afterEach(() => {
  if (originalSecret === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = originalSecret;
  if (originalBotKey === undefined) delete process.env.BOT_ENCRYPTION_KEY;
  else process.env.BOT_ENCRYPTION_KEY = originalBotKey;
  if (originalKeyring === undefined) delete process.env.APP_DATA_ENCRYPTION_KEYRING;
  else process.env.APP_DATA_ENCRYPTION_KEYRING = originalKeyring;
  if (originalActiveKeyId === undefined) delete process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;
  else process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID = originalActiveKeyId;
});

function legacyCiphertext(plaintext: string): string {
  const key = createHmac("sha256", "bot-credentials").update(process.env.SESSION_SECRET!).digest();
  const iv = randomBytes(16);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return [iv.toString("hex"), cipher.getAuthTag().toString("hex"), encrypted.toString("hex")].join(":");
}

describe("stored integration credentials", () => {
  it("writes versioned authenticated ciphertext", () => {
    const stored = encryptCredentials("private-integration-token");
    expect(stored).toMatch(/^app:v2:k1:/);
    expect(stored).not.toContain("private-integration-token");
    expect(decryptCredentials(stored)).toBe("private-integration-token");
    expect(() => decryptCredentials(`${stored.slice(0, -1)}x`)).toThrow();
    expect(() => decryptCredentials(stored.replace(/^app:v2:/, "app:v3:"))).toThrow();
    expect(() => decryptCredentials(stored.replace(/^app:/, "corrupt:"))).toThrow();
  });

  it("writes with the helper key only without a keyring, then moves that data to the keyring", () => {
    process.env.BOT_ENCRYPTION_KEY = "test-only-dedicated-bot-key";
    const keyring = process.env.APP_DATA_ENCRYPTION_KEYRING;
    delete process.env.APP_DATA_ENCRYPTION_KEYRING;
    const stored = encryptCredentials("dedicated-private-token");
    expect(stored).toMatch(/^v1:[0-9a-f]{24}:[0-9a-f]{32}:/);
    expect(decryptCredentials(stored)).toBe("dedicated-private-token");
    expect(decryptCredentialsWithStatus(stored).needsReencryption).toBe(false);
    process.env.APP_DATA_ENCRYPTION_KEYRING = keyring;
    expect(decryptCredentialsWithStatus(stored)).toEqual({ plaintext: "dedicated-private-token", needsReencryption: true });
    expect(encryptCredentials("dedicated-private-token")).toMatch(/^app:v2:k1:/);
  });

  it("no longer reads ciphertext made with SESSION_SECRET and fails closed on malformed envelopes", () => {
    const oldEnvelope = legacyCiphertext("legacy-secret");
    expect(() => decryptCredentials(oldEnvelope)).toThrow();
    expect(() => decryptCredentials(`${"a".repeat(32)}:${"b".repeat(32)}:not-hex`)).toThrow();
    expect(() => decryptCredentials("v2:short:short:payload")).toThrow(/version/i);
    const warning = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(decryptCredentials("legacy-plaintext-token")).toBe("legacy-plaintext-token");
    expect(warning).toHaveBeenCalledTimes(1);
    expect(warning.mock.calls[0]?.[0]).not.toContain("legacy-plaintext-token");
    warning.mockRestore();
  });

  it("labels legacy plaintext as migration-needed without including its value in metadata", () => {
    expect(decryptCredentialsWithMetadata("legacy-plaintext-token")).toEqual({
      plaintext: "legacy-plaintext-token",
      format: "legacy-plaintext",
      needsReEncryption: true,
    });
  });

  it("reports key rotation and fails closed when the referenced key is unavailable", () => {
    const stored = encryptCredentials("private-rotating-token");
    process.env.APP_DATA_ENCRYPTION_KEYRING = JSON.stringify({
      k1: Buffer.alloc(32, 11).toString("base64"),
      k2: Buffer.alloc(32, 12).toString("base64"),
    });
    process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID = "k2";

    const decoded = decryptCredentialsWithMetadata(stored);
    expect(decoded).toMatchObject({
      plaintext: "private-rotating-token",
      format: "app-v2",
      needsReEncryption: true,
    });
    const rotated = encryptCredentials(decoded.plaintext);
    expect(rotated).toMatch(/^app:v2:k2:/);
    expect(decryptCredentialsWithMetadata(rotated).needsReEncryption).toBe(false);

    process.env.APP_DATA_ENCRYPTION_KEYRING = JSON.stringify({
      k2: Buffer.alloc(32, 12).toString("base64"),
    });
    expect(() => decryptCredentialsWithMetadata(stored)).toThrow();
  });
});

describe("Twilio webhook signatures", () => {
  it("accepts the provider signature and rejects mismatches without a timing-sensitive string compare", () => {
    const url = "https://example.test/api/twilio/callback";
    const authToken = "test-auth-token";
    const params: Record<string, string> = { To: "+15551234567", CallSid: "CA123", From: "+15557654321" };
    const data = url + Object.keys(params).sort().map((key) => key + params[key]).join("");
    const signature = createHmac("sha1", authToken).update(data).digest("base64");

    expect(verifyTwilioSignature(signature, url, params, authToken)).toBe(true);
    expect(verifyTwilioSignature(`${signature.slice(0, -1)}x`, url, params, authToken)).toBe(false);
    expect(verifyTwilioSignature("x".repeat(100_000), url, params, authToken)).toBe(false);
  });
});
