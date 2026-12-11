import { afterEach, describe, expect, it, vi } from "vitest";
import { Resend } from "resend";
import { getUncachableResendClient as getReplitResendClient } from "./resend";
import { getUncachableResendClient } from "./resend-client";

vi.mock("./resend", () => ({
  getUncachableResendClient: vi.fn(async () => ({
    client: { provider: "replit-connector" },
    fromEmail: "Replit connector sender",
  })),
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("Resend client selection", () => {
  it("uses direct Resend credentials and sender configuration when present", async () => {
    vi.stubEnv("RESEND_API_KEY", "test-resend-key");
    vi.stubEnv("RESEND_FROM_EMAIL", "SALARYMAN <mail@example.test>");

    const result = await getUncachableResendClient();

    expect(result.client).toBeInstanceOf(Resend);
    expect(result.fromEmail).toBe("SALARYMAN <mail@example.test>");
    expect(getReplitResendClient).not.toHaveBeenCalled();
  });

  it("fails explicitly when the direct API key has no sender address", async () => {
    vi.stubEnv("RESEND_API_KEY", "test-resend-key");
    vi.stubEnv("RESEND_FROM_EMAIL", "");

    await expect(getUncachableResendClient()).rejects.toThrow(
      "RESEND_FROM_EMAIL is required when RESEND_API_KEY is configured.",
    );
    expect(getReplitResendClient).not.toHaveBeenCalled();
  });

  it("keeps the Replit connector as fallback when no direct key is configured", async () => {
    vi.stubEnv("RESEND_API_KEY", "");

    const result = await getUncachableResendClient();

    expect(result.fromEmail).toBe("Replit connector sender");
    expect(getReplitResendClient).toHaveBeenCalledOnce();
  });
});
