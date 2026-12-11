import { afterEach, describe, expect, it, vi } from "vitest";
import { getIntegrationStatusSummary } from "./startup-integrations";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("startup integration summary", () => {
  it("always reports SALARYMAN as primary and only reports configured Replit fallback", () => {
    vi.stubEnv("REPL_ID", "test-repl");
    vi.stubEnv("REPLIT_AUTH_FALLBACK_ENABLED", "true");
    const enabled = getIntegrationStatusSummary();
    expect(enabled.auth).toBe("enabled(salaryman)");
    expect(enabled.replitAuth).toBe("enabled(fallback)");

    vi.stubEnv("REPLIT_AUTH_FALLBACK_ENABLED", "false");
    expect(getIntegrationStatusSummary().replitAuth).toBe("disabled");
  });

  it("reports direct Resend without requiring Replit connector credentials", () => {
    vi.stubEnv("RESEND_API_KEY", "test-resend-key");
    vi.stubEnv("RESEND_FROM_EMAIL", "SALARYMAN <mail@example.test>");
    vi.stubEnv("REPLIT_CONNECTORS_HOSTNAME", "");
    vi.stubEnv("REPL_IDENTITY", "");
    vi.stubEnv("WEB_REPL_RENEWAL", "");

    expect(getIntegrationStatusSummary().resend).toBe("enabled(direct)");
  });

  it("reports direct Resend as misconfigured when its sender is missing", () => {
    vi.stubEnv("RESEND_API_KEY", "test-resend-key");
    vi.stubEnv("RESEND_FROM_EMAIL", "");

    expect(getIntegrationStatusSummary().resend).toBe("misconfigured");
  });

  it("reports the Replit Resend connector as the fallback", () => {
    vi.stubEnv("RESEND_API_KEY", "");
    vi.stubEnv("REPLIT_CONNECTORS_HOSTNAME", "connectors.example.test");
    vi.stubEnv("REPL_IDENTITY", "test-identity");

    expect(getIntegrationStatusSummary().resend).toBe("enabled(replit)");
  });
});
