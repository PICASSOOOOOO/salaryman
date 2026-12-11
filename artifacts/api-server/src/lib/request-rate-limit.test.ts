import { describe, expect, it } from "vitest";
import { consumeRequestRateLimit } from "./request-rate-limit";

describe("request rate limit", () => {
  it("allows up to the configured count per key and window", () => {
    const key = `rate-limit-test:${Date.now()}`;
    expect(consumeRequestRateLimit(key, 2, 60_000, 1_000)).toBe(true);
    expect(consumeRequestRateLimit(key, 2, 60_000, 1_001)).toBe(true);
    expect(consumeRequestRateLimit(key, 2, 60_000, 1_002)).toBe(false);
    expect(consumeRequestRateLimit(`${key}:other`, 2, 60_000, 1_002)).toBe(true);
  });

  it("resets the key when its window expires", () => {
    const key = `rate-limit-expiry:${Date.now()}`;
    expect(consumeRequestRateLimit(key, 1, 100, 1_000)).toBe(true);
    expect(consumeRequestRateLimit(key, 1, 100, 1_099)).toBe(false);
    expect(consumeRequestRateLimit(key, 1, 100, 1_100)).toBe(true);
  });
});
