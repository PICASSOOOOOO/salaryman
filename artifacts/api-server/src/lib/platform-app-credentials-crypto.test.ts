import { afterEach, describe, expect, it, vi } from "vitest";
import {
  decryptPlatformAppCredentials,
  encryptPlatformAppCredentials,
  readPlatformAppConfigCredentials,
} from "./platform-app-credentials-crypto";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("platform connected-app credential encryption", () => {
  it("encrypts credentials with org/app context and never stores plaintext fields", () => {
    vi.stubEnv("APP_DATA_ENCRYPTION_KEYRING", JSON.stringify({ key1: "a".repeat(32) }));
    vi.stubEnv("APP_DATA_ENCRYPTION_ACTIVE_KEY_ID", "key1");

    const input = { apiKey: "secret-api-key", password: "private-password" };
    const stored = encryptPlatformAppCredentials(input, "org-1", "tax-provider");
    expect(JSON.stringify(stored)).not.toContain("secret-api-key");
    expect(JSON.stringify(stored)).not.toContain("private-password");
    expect(decryptPlatformAppCredentials(stored, "org-1", "tax-provider").credentials).toEqual(input);
    expect(() => decryptPlatformAppCredentials(stored, "org-2", "tax-provider")).toThrow();
  });

  it("reads legacy plaintext credentials for migration without marking them encrypted", () => {
    const legacy = { credentials: { login: "operator", password: "legacy-password" } };
    const result = readPlatformAppConfigCredentials(legacy, "org-1", "social-app");
    expect(result.credentials).toEqual(legacy.credentials);
    expect(result.needsReEncryption).toBe(true);
  });
});
