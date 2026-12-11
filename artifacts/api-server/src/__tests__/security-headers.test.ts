import request from "supertest";
import { afterEach, describe, expect, it, vi } from "vitest";
import app from "../app";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("security headers", () => {
  it("sets strict browser headers and HSTS for production HTTPS behind a proxy", async () => {
    vi.stubEnv("NODE_ENV", "production");

    const response = await request(app)
      .get("/api/healthz")
      .set("X-Forwarded-Proto", "https");

    expect(response.status).toBe(200);
    expect(response.headers["x-powered-by"]).toBeUndefined();
    expect(response.headers["x-content-type-options"]).toBe("nosniff");
    expect(response.headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(response.headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(response.headers["permissions-policy"]).toContain("microphone=(self)");
    expect(response.headers["content-security-policy"]).toContain("object-src 'none'");
    expect(response.headers["strict-transport-security"]).toBe("max-age=31536000");
  });

  it("does not set HSTS in development", async () => {
    vi.stubEnv("NODE_ENV", "development");

    const response = await request(app)
      .get("/api/healthz")
      .set("X-Forwarded-Proto", "https");

    expect(response.status).toBe(200);
    expect(response.headers["strict-transport-security"]).toBeUndefined();
  });
});
