import { afterEach, describe, expect, it, vi } from "vitest";
import { getPublicBaseUrl, getPublicHost } from "./public-base-url";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("public base URL", () => {
  it("normalizes the configured public origin", () => {
    vi.stubEnv("PUBLIC_BASE_URL", "https://salaryman.example/");
    vi.stubEnv("NODE_ENV", "production");

    expect(getPublicBaseUrl()).toBe("https://salaryman.example");
    expect(getPublicHost()).toBe("salaryman.example");
  });

  it("uses the forwarded request origin only outside production", () => {
    vi.stubEnv("PUBLIC_BASE_URL", "");
    vi.stubEnv("NODE_ENV", "development");

    expect(getPublicBaseUrl({
      protocol: "http",
      get: (name) => ({
        "x-forwarded-host": "preview.example",
        "x-forwarded-proto": "https",
      } as Record<string, string>)[name],
    })).toBe("https://preview.example");
  });

  it("falls back to legacy Replit origin vars when PUBLIC_BASE_URL is unset", () => {
    vi.stubEnv("PUBLIC_BASE_URL", "");
    vi.stubEnv("APP_BASE_URL", "");
    vi.stubEnv("APP_DOMAIN", "");
    vi.stubEnv("REPLIT_DEPLOYMENT_URL", "");
    vi.stubEnv("REPLIT_DOMAINS", "");
    vi.stubEnv("REPLIT_DEV_DOMAIN", "fallback.replit.dev");
    vi.stubEnv("NODE_ENV", "production");

    expect(getPublicBaseUrl()).toBe("https://fallback.replit.dev");
    expect(getPublicHost()).toBe("fallback.replit.dev");
  });

  it("fails closed when production has no public base URL", () => {
    vi.stubEnv("PUBLIC_BASE_URL", "");
    vi.stubEnv("APP_BASE_URL", "");
    vi.stubEnv("APP_DOMAIN", "");
    vi.stubEnv("REPLIT_DEPLOYMENT_URL", "");
    vi.stubEnv("REPLIT_DOMAINS", "");
    vi.stubEnv("REPLIT_DEV_DOMAIN", "");
    vi.stubEnv("NODE_ENV", "production");

    expect(() => getPublicBaseUrl()).toThrow("PUBLIC_BASE_URL must be set");
    expect(() => getPublicBaseUrl({
      protocol: "https",
      get: () => "untrusted.example",
    })).toThrow("PUBLIC_BASE_URL must be set");
  });

  it("rejects non-origin values and non-local HTTP", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("PUBLIC_BASE_URL", "https://salaryman.example/path");
    expect(() => getPublicBaseUrl()).toThrow("only the public origin");

    vi.stubEnv("NODE_ENV", "development");
    vi.stubEnv("PUBLIC_BASE_URL", "http://salaryman.example");
    expect(() => getPublicBaseUrl()).toThrow("HTTPS outside localhost");
  });
});
