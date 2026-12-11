#!/usr/bin/env node
import { pathToFileURL } from "node:url";

export function parseSmokeCheckArgs(argv) {
  let baseUrl = "";
  let expectAuth = null;
  let timeoutMs = 15_000;

  for (const arg of argv) {
    if (arg === "--help" || arg === "-h") {
      return { help: true, baseUrl: "", expectAuth: null, timeoutMs };
    }
    if (arg.startsWith("--expect-auth=")) {
      const value = arg.slice("--expect-auth=".length).trim().toLowerCase();
      if (value !== "clerk" && value !== "replit") {
        throw new Error(`Invalid --expect-auth="${value}". Use clerk or replit.`);
      }
      expectAuth = value;
      continue;
    }
    if (arg.startsWith("--timeout-ms=")) {
      const parsed = Number(arg.slice("--timeout-ms=".length));
      if (!Number.isFinite(parsed) || parsed < 1000 || parsed > 120_000) {
        throw new Error("--timeout-ms must be between 1000 and 120000.");
      }
      timeoutMs = Math.floor(parsed);
      continue;
    }
    if (arg.startsWith("-")) {
      throw new Error(`Unknown option: ${arg}`);
    }
    if (!baseUrl) {
      baseUrl = arg.trim();
    } else {
      throw new Error(`Unexpected extra argument: ${arg}`);
    }
  }

  if (!baseUrl) {
    throw new Error("Missing required <base-url> argument (e.g. https://salaryman-ptu.onrender.com).");
  }

  const parsedUrl = new URL(baseUrl);
  if (parsedUrl.protocol !== "https:" && parsedUrl.protocol !== "http:") {
    throw new Error("Base URL must start with http:// or https://.");
  }

  return {
    help: false,
    baseUrl: parsedUrl.origin,
    expectAuth,
    timeoutMs,
  };
}

export async function runSmokeChecks({
  baseUrl,
  expectAuth = null,
  timeoutMs = 15_000,
  fetchImpl = globalThis.fetch,
}) {
  const results = [];
  let detectedAuthProvider = null;

  async function request(path, { redirect = "follow" } = {}) {
    return fetchImpl(`${baseUrl}${path}`, {
      method: "GET",
      redirect,
      headers: { Accept: "application/json, text/html;q=0.9, */*;q=0.8" },
      signal: AbortSignal.timeout(timeoutMs),
    });
  }

  async function runCheck(name, fn) {
    try {
      const detail = await fn();
      results.push({ name, ok: true, detail });
    } catch (error) {
      results.push({
        name,
        ok: false,
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  }

  await runCheck("GET /api/healthz", async () => {
    const res = await request("/api/healthz");
    if (res.status !== 200) throw new Error(`Expected HTTP 200, got ${res.status}`);
    const body = await res.json();
    if (body?.status !== "ok") throw new Error(`Unexpected payload: ${JSON.stringify(body)}`);
    return "200 ok";
  });

  await runCheck("GET /api/auth/config", async () => {
    const res = await request("/api/auth/config");
    if (res.status !== 200) throw new Error(`Expected HTTP 200, got ${res.status}`);
    const body = await res.json();
    if (body?.provider !== "clerk" && body?.provider !== "replit") {
      throw new Error(`Unexpected provider: ${JSON.stringify(body?.provider)}`);
    }
    detectedAuthProvider = body.provider;
    if (expectAuth && body.provider !== expectAuth) {
      throw new Error(`Expected provider=${expectAuth}, got provider=${body.provider}`);
    }
    if (body.provider === "clerk") {
      if (typeof body.clerkPublishableKey !== "string" || !body.clerkPublishableKey.startsWith("pk_")) {
        throw new Error("provider=clerk but clerkPublishableKey is missing or invalid.");
      }
      return "200 provider=clerk (publishable key present)";
    }
    return "200 provider=replit";
  });

  await runCheck("GET /api/auth/user (unauthenticated)", async () => {
    const res = await request("/api/auth/user");
    if (res.status !== 200) throw new Error(`Expected HTTP 200, got ${res.status}`);
    const body = await res.json();
    if (body?.user !== null) throw new Error("Expected { user: null } for anonymous request.");
    return "200 user=null";
  });

  await runCheck("GET /api/auth/replit/emails (auth gate)", async () => {
    const res = await request("/api/auth/replit/emails");
    if (res.status !== 401) {
      throw new Error(`Expected HTTP 401 on protected endpoint, got ${res.status}`);
    }
    return "401 Unauthorized";
  });

  await runCheck("GET /api/login (redirect)", async () => {
    const res = await request("/api/login", { redirect: "manual" });
    if (res.status < 300 || res.status >= 400) {
      throw new Error(`Expected 3xx redirect, got HTTP ${res.status}`);
    }
    const location = res.headers.get("location") || "";
    if (!location) throw new Error("Redirect missing Location header.");
    const expectedProvider = expectAuth || detectedAuthProvider;
    if (expectedProvider === "clerk" && !location.includes("/sign-in")) {
      throw new Error(`Expected Clerk login redirect to /sign-in, got ${location}`);
    }
    return `${res.status} redirect`;
  });

  await runCheck("GET / (SPA shell)", async () => {
    const res = await request("/");
    if (res.status !== 200) throw new Error(`Expected HTTP 200, got ${res.status}`);
    const html = await res.text();
    if (!html.includes('id="root"')) {
      throw new Error('Response HTML does not contain id="root".');
    }
    return "200 HTML (#root present)";
  });

  await runCheck("GET /sign-in (SPA fallback)", async () => {
    const res = await request("/sign-in");
    if (res.status !== 200) throw new Error(`Expected HTTP 200, got ${res.status}`);
    const html = await res.text();
    if (!html.includes('id="root"')) {
      throw new Error('Response HTML does not contain id="root".');
    }
    return "200 HTML (#root present)";
  });

  const failed = results.filter((r) => !r.ok);
  return {
    ok: failed.length === 0,
    baseUrl,
    detectedAuthProvider,
    results,
  };
}

async function main() {
  const parsed = parseSmokeCheckArgs(process.argv.slice(2));
  if (parsed.help) {
    console.log(
      [
        "Usage: scripts/smoke-check-render.sh <base-url> [options]",
        "",
        "Runs read-only post-deploy smoke checks against a Render PTU/PU or custom-domain URL.",
        "",
        "Options:",
        "  --expect-auth=clerk|replit   Fail if /api/auth/config reports a different provider",
        "  --timeout-ms=N               Per-request timeout in ms (default: 15000)",
      ].join("\n"),
    );
    return;
  }

  console.log(`[Smoke Check] Target: ${parsed.baseUrl}`);
  const report = await runSmokeChecks(parsed);
  for (const item of report.results) {
    const badge = item.ok ? "PASS" : "FAIL";
    console.log(`  [${badge}] ${item.name} — ${item.detail}`);
  }

  if (!report.ok) {
    const failCount = report.results.filter((r) => !r.ok).length;
    console.error(`ERROR: ${failCount}/${report.results.length} smoke check(s) failed.`);
    process.exitCode = 1;
    return;
  }

  console.log(`OK: All ${report.results.length} smoke checks passed (auth=${report.detectedAuthProvider}).`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((error) => {
    console.error("[Smoke Check] Fatal:", error instanceof Error ? error.message : String(error));
    process.exit(1);
  });
}
