import { beforeEach, describe, expect, it } from "vitest";
import { decryptSocialCredentials, encryptSocialCredentials } from "./social-credentials-crypto";

describe("social credential encryption", () => {
  beforeEach(() => {
    process.env.SESSION_SECRET = "test-session-secret-with-enough-entropy";
    process.env.APP_DATA_ENCRYPTION_KEYRING = JSON.stringify({
      k1: Buffer.alloc(32, 13).toString("base64"),
    });
    delete process.env.APP_DATA_ENCRYPTION_ACTIVE_KEY_ID;
    delete process.env.SOCIAL_CREDENTIALS_ENCRYPTION_KEY;
  });

  it("stores credentials as an authenticated encrypted envelope", () => {
    const credentials = { clientId: "client-id", clientSecret: "private-value" };
    const stored = encryptSocialCredentials(credentials, "user-1", "threads");

    expect(stored.__socialCredentials).toBe("v2");
    expect(JSON.stringify(stored)).not.toContain("private-value");
    expect(decryptSocialCredentials(stored, "user-1", "threads")).toEqual({
      credentials,
      needsEncryption: false,
    });
  });

  it("writes with the helper key only without a keyring, then moves that data to the keyring", () => {
    process.env.SOCIAL_CREDENTIALS_ENCRYPTION_KEY = "test-only-social-key";
    const keyring = process.env.APP_DATA_ENCRYPTION_KEYRING;
    delete process.env.APP_DATA_ENCRYPTION_KEYRING;
    const credentials = { accessToken: "private-social-token" };
    const stored = encryptSocialCredentials(credentials, "user-1", "threads");
    expect(stored.__socialCredentials).toBe("v1");
    expect(JSON.stringify(stored)).not.toContain("private-social-token");
    expect(decryptSocialCredentials(stored, "user-1", "threads")).toEqual({
      credentials,
      needsEncryption: false,
    });
    process.env.APP_DATA_ENCRYPTION_KEYRING = keyring;
    expect(decryptSocialCredentials(stored, "user-1", "threads")).toEqual({ credentials, needsEncryption: true });
    expect(encryptSocialCredentials(credentials, "user-1", "threads").__socialCredentials).toBe("v2");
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
});
