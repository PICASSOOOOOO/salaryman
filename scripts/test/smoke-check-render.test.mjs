import test from "node:test";
import assert from "node:assert/strict";
import { parseSmokeCheckArgs, runSmokeChecks } from "../smoke-check-render.mjs";

function makeResponse(status, body, headers = {}) {
  const isJson = typeof body === "object" && body !== null;
  const textBody = isJson ? JSON.stringify(body) : String(body);
  return {
    status,
    headers: new Headers(headers),
    async json() {
      return JSON.parse(textBody);
    },
    async text() {
      return textBody;
    },
  };
}

test("parseSmokeCheckArgs parses URL and flags and rejects invalid values", () => {
  const parsed = parseSmokeCheckArgs([
    "https://salaryman-ptu.onrender.com/ignored-path",
    "--expect-auth=salaryman",
    "--timeout-ms=5000",
  ]);
  assert.equal(parsed.baseUrl, "https://salaryman-ptu.onrender.com");
  assert.equal(parsed.expectAuth, "salaryman");
  assert.equal(parsed.timeoutMs, 5000);

  assert.throws(() => parseSmokeCheckArgs([]), /Missing required/);
  assert.throws(
    () => parseSmokeCheckArgs(["https://example.com", "--expect-auth=ldap"]),
    /Invalid --expect-auth/,
  );
});

test("runSmokeChecks passes for a healthy SALARYMAN-auth Render deployment", async () => {
  const mockFetch = async (url) => {
    const path = new URL(url).pathname;
    if (path === "/api/healthz") return makeResponse(200, { status: "ok" });
    if (path === "/api/auth/config") {
      return makeResponse(200, {
        provider: "salaryman",
        replitFallbackEnabled: true,
        googleEnabled: false,
      });
    }
    if (path === "/api/auth/user") return makeResponse(200, { user: null });
    if (path === "/api/auth/replit/emails") return makeResponse(401, { error: "Login required" });
    if (path === "/api/login") {
      return makeResponse(302, "", { location: "/sign-in?returnTo=%2F" });
    }
    if (path === "/" || path === "/sign-in") {
      return makeResponse(200, '<!doctype html><div id="root"></div>');
    }
    return makeResponse(404, { error: "Not found" });
  };

  const report = await runSmokeChecks({
    baseUrl: "https://salaryman-ptu.onrender.com",
    expectAuth: "salaryman",
    fetchImpl: mockFetch,
  });

  assert.equal(report.ok, true);
  assert.equal(report.detectedAuthProvider, "salaryman");
  assert.equal(report.results.length, 7);
});

test("runSmokeChecks fails when auth provider mismatches or auth gate leaks 200", async () => {
  const mockFetch = async (url) => {
    const path = new URL(url).pathname;
    if (path === "/api/healthz") return makeResponse(200, { status: "ok" });
    if (path === "/api/auth/config") {
      return makeResponse(200, {
        provider: "replit",
        replitFallbackEnabled: true,
        googleEnabled: false,
      });
    }
    if (path === "/api/auth/user") return makeResponse(200, { user: null });
    if (path === "/api/auth/replit/emails") return makeResponse(200, { emails: [] });
    if (path === "/api/login") return makeResponse(503, "unavailable");
    if (path === "/" || path === "/sign-in") {
      return makeResponse(200, '<!doctype html><div id="root"></div>');
    }
    return makeResponse(404, {});
  };

  const report = await runSmokeChecks({
    baseUrl: "https://salaryman-ptu.onrender.com",
    expectAuth: "salaryman",
    fetchImpl: mockFetch,
  });

  assert.equal(report.ok, false);
  const failedNames = report.results.filter((r) => !r.ok).map((r) => r.name);
  assert.deepEqual(failedNames, [
    "GET /api/auth/config",
    "GET /api/auth/replit/emails (auth gate)",
    "GET /api/login (redirect)",
  ]);
});
