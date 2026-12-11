import { createCipheriv, createHmac, randomBytes } from "crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { decryptSocialCredentials, encryptSocialCredentials } from "./social-credentials-crypto";

// What the helper wrote under a given secret (same v1 envelope as today).
function encryptWithSecret(credentials: Record<string, string>, userId: string, provider: string, secret: string) {
  const key = createHmac("sha256", "salaryman-social-credentials-v1").update(secret).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(`social:v1:${userId}:${provider}`, "utf8"));
  const data = Buffer.concat([cipher.update(JSON.stringify(credentials), "utf8"), cipher.final()]);
  return {
    __socialCredentials: "v1",
    iv: iv.toString("base64url"),
    tag: cipher.getAuthTag().toString("base64url"),
    data: data.toString("base64url"),
  };
}

describe("social credential encryption", () => {
  beforeEach(() => {
    vi.stubEnv("SOCIAL_CREDENTIALS_ENCRYPTION_KEY", "social-test-dedicated-key");
    vi.stubEnv("SESSION_SECRET", "test-session-secret-with-enough-entropy");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("stores credentials as an authenticated encrypted envelope", () => {
    const credentials = { clientId: "client-id", clientSecret: "private-value" };
    const stored = encryptSocialCredentials(credentials, "user-1", "threads");

    expect(stored.__socialCredentials).toBe("v1");
    expect(JSON.stringify(stored)).not.toContain("private-value");
    expect(decryptSocialCredentials(stored, "user-1", "threads")).toEqual({
      credentials,
      needsEncryption: false,
    });
  });

  it("binds ciphertext to its user and platform", () => {
    const stored = encryptSocialCredentials({ token: "private-value" }, "user-1", "threads");
    expect(() => decryptSocialCredentials(stored, "user-2", "threads")).toThrow();
    expect(() => decryptSocialCredentials(stored, "user-1", "instagram")).toThrow();
  });

  it("recognizes legacy plaintext for lazy migration", () => {
    expect(decryptSocialCredentials({ appPassword: "legacy-secret" }, "user-1", "bluesky")).toEqual({
      credentials: { appPassword: "legacy-secret" },
      needsEncryption: true,
    });
  });

  it("requires SOCIAL_CREDENTIALS_ENCRYPTION_KEY and never falls back to SESSION_SECRET", () => {
    vi.stubEnv("SOCIAL_CREDENTIALS_ENCRYPTION_KEY", "");
    expect(() => encryptSocialCredentials({ token: "x" }, "user-1", "threads"))
      .toThrow(/SOCIAL_CREDENTIALS_ENCRYPTION_KEY must be set/);
    const legacy = encryptWithSecret({ token: "x" }, "user-1", "threads", "test-session-secret-with-enough-entropy");
    expect(() => decryptSocialCredentials(legacy, "user-1", "threads"))
      .toThrow(/SOCIAL_CREDENTIALS_ENCRYPTION_KEY must be set/);
  });

  it("still reads envelopes written with the old SESSION_SECRET fallback and flags them for re-encryption", () => {
    const legacy = encryptWithSecret({ token: "old" }, "user-1", "threads", "test-session-secret-with-enough-entropy");
    expect(decryptSocialCredentials(legacy, "user-1", "threads")).toEqual({
      credentials: { token: "old" },
      needsEncryption: true,
    });
    expect(() => decryptSocialCredentials(legacy, "user-2", "threads")).toThrow();
  });

  it("reads envelopes already written with the dedicated key without flagging them", () => {
    const existing = encryptWithSecret({ token: "kept" }, "user-1", "threads", "social-test-dedicated-key");
    expect(decryptSocialCredentials(existing, "user-1", "threads")).toEqual({
      credentials: { token: "kept" },
      needsEncryption: false,
    });
  });
});
