import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createCipheriv, createHmac, randomBytes } from "node:crypto";
import {
  decryptSessionProfileName,
  decryptSessionToken,
  encryptSessionProfileName,
  encryptSessionToken,
} from "./session-token-crypto";

const originalSecret = process.env.SESSION_SECRET;
const originalKeyring = process.env.APP_DATA_ENCRYPTION_KEYRING;
const originalActiveKeyId = process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;

beforeEach(() => {
  process.env.SESSION_SECRET = "test-session-secret-for-token-encryption";
  process.env.APP_DATA_ENCRYPTION_KEYRING = JSON.stringify({
    k1: Buffer.alloc(32, 7).toString("base64"),
  });
  delete process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;
});

afterEach(() => {
  if (originalSecret === undefined) delete process.env.SESSION_SECRET;
  else process.env.SESSION_SECRET = originalSecret;
  if (originalKeyring === undefined) delete process.env.APP_DATA_ENCRYPTION_KEYRING;
  else process.env.APP_DATA_ENCRYPTION_KEYRING = originalKeyring;
  if (originalActiveKeyId === undefined) delete process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;
  else process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID = originalActiveKeyId;
});

function makeLegacySessionEnvelope(token: string, sid: string, field: "access_token" | "refresh_token") {
  const key = createHmac("sha256", process.env.SESSION_SECRET!)
    .update("salaryman:oidc-session-tokens:v1")
    .digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(`salaryman-session:${sid}:${field}:v1`, "utf8"));
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return [
    "enc:v1",
    iv.toString("base64url"),
    cipher.getAuthTag().toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(":");
}

describe("persisted session token encryption", () => {
  it("encrypts tokens with the independent versioned keyring and binds them to the session context", () => {
    const stored = encryptSessionToken("private-access-token", "sid-1", "access_token");
    expect(stored).toMatch(/^app:v2:k1:/);
    expect(stored).not.toContain("private-access-token");
    expect(decryptSessionToken(stored, "sid-1", "access_token")).toEqual({
      token: "private-access-token",
      needsEncryption: false,
    });
    expect(() => decryptSessionToken(stored, "sid-2", "access_token")).toThrow();
    expect(() => decryptSessionToken(stored, "sid-1", "refresh_token")).toThrow();
  });

  it("recognizes legacy plaintext for lazy migration and rejects tampering", () => {
    expect(decryptSessionToken("legacy-access-token", "sid-1", "access_token")).toEqual({
      token: "legacy-access-token",
      needsEncryption: true,
    });
    const stored = encryptSessionToken("private-token", "sid-1", "refresh_token");
    expect(() => decryptSessionToken(`${stored.slice(0, -1)}x`, "sid-1", "refresh_token")).toThrow();
    expect(() => decryptSessionToken(stored.replace(/^app:v2:/, "app:v3:"), "sid-1", "refresh_token")).toThrow();
    expect(() => decryptSessionToken("enc:v2:truncated", "sid-1", "refresh_token")).toThrow();
  });

  it("decrypts old session envelopes and marks them for migration", () => {
    const stored = makeLegacySessionEnvelope("old-access-token", "sid-legacy", "access_token");
    expect(decryptSessionToken(stored, "sid-legacy", "access_token")).toEqual({
      token: "old-access-token",
      needsEncryption: true,
    });
  });
});

describe("persisted session profile-name encryption", () => {
  it("encrypts names and binds them to the user, session, and field", () => {
    const stored = encryptSessionProfileName("Ada", "sid-name-1", "user-1", "first_name");
    expect(stored).toMatch(/^app:v2:k1:/);
    expect(stored).not.toContain("Ada");
    expect(decryptSessionProfileName(stored, "sid-name-1", "user-1", "first_name")).toEqual({
      name: "Ada",
      needsEncryption: false,
    });
    expect(() => decryptSessionProfileName(stored, "sid-name-2", "user-1", "first_name")).toThrow();
    expect(() => decryptSessionProfileName(stored, "sid-name-1", "user-2", "first_name")).toThrow();
    expect(() => decryptSessionProfileName(stored, "sid-name-1", "user-1", "last_name")).toThrow();
  });

  it("marks legacy session names for lazy migration and preserves nulls", () => {
    expect(decryptSessionProfileName("Legacy", "sid-name-1", "user-1", "first_name")).toEqual({
      name: "Legacy",
      needsEncryption: true,
    });
    expect(decryptSessionProfileName(null, "sid-name-1", "user-1", "last_name")).toEqual({
      name: null,
      needsEncryption: false,
    });
    expect(encryptSessionProfileName(null, "sid-name-1", "user-1", "last_name")).toBeNull();
  });

  it("fails closed for malformed session profile-name envelopes", () => {
    expect(() => decryptSessionProfileName("app:v2:broken", "sid-name-1", "user-1", "first_name")).toThrow();
  });
});
