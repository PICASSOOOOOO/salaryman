import { afterEach, describe, expect, it, vi } from "vitest";
import { probeResend } from "./connection-probes";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("Resend connection probe", () => {
  it("checks direct Resend credentials without resolving the Replit connector", async () => {
    vi.stubEnv("RESEND_API_KEY", "test-resend-api-key");
    vi.stubEnv("RESEND_FROM_EMAIL", "SALARYMAN <mail@example.test>");
    vi.stubEnv("REPLIT_CONNECTORS_HOSTNAME", "");
    const fetchMock = vi.fn<typeof fetch>(async () => new Response('{"data":[]}', { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const result = await probeResend();

    expect(result.status).toBe("PASS");
    expect(result.detail).not.toContain("test-resend-api-key");
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0]?.[0]).toBe("https://api.resend.com/domains");
  });
});
