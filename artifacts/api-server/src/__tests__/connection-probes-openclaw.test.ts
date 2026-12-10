import { afterEach, describe, expect, it, vi } from "vitest";

describe("OpenClaw connection probe transport", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("fails without opening a socket for a remote cleartext gateway", async () => {
    vi.stubEnv("OPENCLAW_GATEWAY_URL", "ws://gateway.example.test/socket");
    const { probeOpenClaw } = await import("../lib/connection-probes");

    await expect(probeOpenClaw()).resolves.toMatchObject({
      status: "FAIL",
      detail: expect.stringMatching(/production never allows ws|require wss/i),
    });
  });

  it("does not report an insecure loopback URL as production-safe", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("OPENCLAW_GATEWAY_URL", "ws://127.0.0.1:18789");
    const { probeOpenClaw } = await import("../lib/connection-probes");

    await expect(probeOpenClaw()).resolves.toMatchObject({
      status: "FAIL",
      detail: expect.stringContaining("production never allows ws://"),
    });
  });
});
