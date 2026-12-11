import { createCipheriv, createHmac, randomBytes } from "crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  decryptProtectedRecord,
  decryptProtectedRecordWithStatus,
  encryptProtectedRecord,
  maskProtectedRecord,
} from "./org-protected-records-crypto";

// What the helper wrote under the old SESSION_SECRET fallback (same v1 format).
function encryptWithSecret(value: string, orgId: number, secret: string): string {
  const key = createHmac("sha256", "org-protected-records-v1").update(secret).digest();
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(`org:${orgId}`, "utf8"));
  const data = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), data.toString("base64url")].join(":");
}

beforeEach(() => {
  vi.stubEnv("ORG_RECORDS_ENCRYPTION_KEY", "org-record-test-dedicated-key");
  vi.stubEnv("SESSION_SECRET", "org-record-test-session-secret");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("organization protected-record encryption", () => {
  it("round-trips only inside the same organization context", () => {
    const encrypted = encryptProtectedRecord("98-7654321", 42);
    expect(encrypted).not.toContain("98-7654321");
    expect(decryptProtectedRecord(encrypted, 42)).toBe("98-7654321");
    expect(() => decryptProtectedRecord(encrypted, 43)).toThrow();
  });

  it("fails closed for malformed and tampered payloads", () => {
    expect(() => decryptProtectedRecord("plaintext", 42)).toThrow(/invalid encrypted format/i);
    const encrypted = encryptProtectedRecord("secret", 42);
    expect(() => decryptProtectedRecord(`${encrypted.slice(0, -1)}x`, 42)).toThrow();
  });

  it("requires ORG_RECORDS_ENCRYPTION_KEY and never falls back to SESSION_SECRET", () => {
    vi.stubEnv("ORG_RECORDS_ENCRYPTION_KEY", "");
    expect(() => encryptProtectedRecord("secret", 42)).toThrow(/ORG_RECORDS_ENCRYPTION_KEY must be set/);
    const legacy = encryptWithSecret("secret", 42, "org-record-test-session-secret");
    expect(() => decryptProtectedRecord(legacy, 42)).toThrow(/ORG_RECORDS_ENCRYPTION_KEY must be set/);
  });

  it("encrypts with the dedicated key, not SESSION_SECRET", () => {
    const encrypted = encryptProtectedRecord("secret", 42);
    vi.stubEnv("ORG_RECORDS_ENCRYPTION_KEY", "some-other-key");
    expect(() => decryptProtectedRecord(encrypted, 42)).toThrow();
  });

  it("still reads records written with the old SESSION_SECRET fallback and flags them", () => {
    const legacy = encryptWithSecret("12-3456789", 42, "org-record-test-session-secret");
    expect(decryptProtectedRecordWithStatus(legacy, 42)).toEqual({ value: "12-3456789", needsReencryption: true });
    expect(() => decryptProtectedRecord(legacy, 43)).toThrow();
  });

  it("reads records already written with the dedicated key without flagging them", () => {
    const existing = encryptWithSecret("12-3456789", 42, "org-record-test-dedicated-key");
    expect(decryptProtectedRecordWithStatus(existing, 42)).toEqual({ value: "12-3456789", needsReencryption: false });
  });

  it("produces masked metadata without exposing the full value", () => {
    expect(maskProtectedRecord("98-7654321")).toBe("••••••4321");
    expect(maskProtectedRecord("1234")).toBe("••••");
  });
});
