import { beforeEach, describe, expect, it, vi } from "vitest";

const mocked = vi.hoisted(() => ({
  execute: vi.fn(),
}));

vi.mock("@workspace/db", () => ({ db: { execute: mocked.execute } }));

import { consumeRequestRateLimit } from "./request-rate-limit";

describe("PostgreSQL-backed request rate limit", () => {
  beforeEach(() => mocked.execute.mockReset());

  it("uses the returned atomic counter to allow or reject requests", async () => {
    mocked.execute
      .mockResolvedValueOnce({ rows: [{ requestCount: 1 }] })
      .mockResolvedValueOnce({ rows: [{ requestCount: 2 }] })
      .mockResolvedValueOnce({ rows: [{ requestCount: 3 }] });

    const key = `rate-limit-test:${Date.now()}`;
    expect(await consumeRequestRateLimit(key, 2, 60_000, 1_000)).toBe(true);
    expect(await consumeRequestRateLimit(key, 2, 60_000, 1_001)).toBe(true);
    expect(await consumeRequestRateLimit(key, 2, 60_000, 1_002)).toBe(false);
    expect(mocked.execute).toHaveBeenCalledTimes(3);
  });

  it("fails closed when PostgreSQL does not return an updated row", async () => {
    mocked.execute.mockResolvedValue({ rows: [] });
    await expect(consumeRequestRateLimit("missing-counter", 1, 60_000, 1_000))
      .rejects.toThrow("Rate-limit counter update returned no row.");
  });
});
