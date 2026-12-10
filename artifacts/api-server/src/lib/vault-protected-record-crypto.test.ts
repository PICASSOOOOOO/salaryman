import { afterEach, describe, expect, it, vi } from "vitest";
import {
  decryptProtectedRecord,
  encryptProtectedRecord,
  protectedRecordSummary,
} from "./vault-protected-record-crypto";

describe("protected Data Vault records", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("encrypts owner- and record-bound payloads without exposing their values", () => {
    vi.stubEnv("APP_DATA_ENCRYPTION_KEYRING", JSON.stringify({ test: "a".repeat(64) }));
    vi.stubEnv("APP_DATA_ENCRYPTION_ACTIVE_KEY_ID", "test");
    const payload = {
      label: "Work account",
      siteOrigin: "https://example.com",
      username: "owner@example.com",
      password: "not-a-real-secret",
    };
    const ciphertext = encryptProtectedRecord("owner-1", "record-1", "credential", payload);

    expect(ciphertext).not.toContain(payload.password);
    expect(decryptProtectedRecord("owner-1", "record-1", "credential", ciphertext)).toEqual(payload);
    expect(() => decryptProtectedRecord("owner-2", "record-1", "credential", ciphertext)).toThrow();
    expect(() => decryptProtectedRecord("owner-1", "record-2", "credential", ciphertext)).toThrow();
  });

  it("omits credential, browser-session, and scraped content from list summaries", () => {
    const credentials = protectedRecordSummary("credential", {
      label: "Work account",
      siteOrigin: "https://example.com",
      username: "owner",
      password: "hidden",
    });
    const session = protectedRecordSummary("browser_session", {
      label: "Browser",
      siteOrigin: "https://example.com",
      sessionState: { cookies: ["hidden"] },
    });
    const scrape = protectedRecordSummary("scraped_data", {
      label: "Article",
      title: "Title",
      sourceUrl: "https://example.com/article",
      capturedAt: "2026-01-01T00:00:00.000Z",
      content: "private page content",
    });

    expect(credentials).not.toHaveProperty("password");
    expect(session).not.toHaveProperty("sessionState");
    expect(scrape).not.toHaveProperty("content");
  });
});
