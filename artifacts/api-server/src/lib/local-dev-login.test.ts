import { describe, expect, it } from "vitest";
import { isLocalDevLoginEnabled, isLoopbackRequest } from "./local-dev-login";

const req = (remoteAddress: string, host: string, forwarded?: string) =>
  ({ socket: { remoteAddress }, headers: { host, ...(forwarded ? { "x-forwarded-host": forwarded } : {}) } }) as never;

describe("local dev login guard", () => {
  it("is off unless explicitly enabled on a non-Replit, non-production machine", () => {
    expect(isLocalDevLoginEnabled({ LOCAL_DEV_LOGIN: "1", NODE_ENV: "development" })).toBe(true);
    expect(isLocalDevLoginEnabled({ NODE_ENV: "development" })).toBe(false);
    expect(isLocalDevLoginEnabled({ LOCAL_DEV_LOGIN: "1", NODE_ENV: "production" })).toBe(false);
    expect(isLocalDevLoginEnabled({ LOCAL_DEV_LOGIN: "1", NODE_ENV: "development", REPL_ID: "x" })).toBe(false);
    expect(isLocalDevLoginEnabled({ LOCAL_DEV_LOGIN: "1", NODE_ENV: "development", REPLIT_DEV_DOMAIN: "x" })).toBe(false);
    expect(isLocalDevLoginEnabled({ LOCAL_DEV_LOGIN: "1", NODE_ENV: "development", REPLIT_DEPLOYMENT: "1" })).toBe(false);
  });

  it("only serves loopback clients on loopback hosts", () => {
    expect(isLoopbackRequest(req("127.0.0.1", "localhost:8080"))).toBe(true);
    expect(isLoopbackRequest(req("::ffff:127.0.0.1", "localhost:8080", "localhost:5173"))).toBe(true);
    expect(isLoopbackRequest(req("10.0.0.5", "localhost:8080"))).toBe(false);
    expect(isLoopbackRequest(req("127.0.0.1", "salaryman.io"))).toBe(false);
    expect(isLoopbackRequest(req("127.0.0.1", "localhost:8080", "evil.example"))).toBe(false);
  });
});
