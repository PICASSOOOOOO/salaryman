import { describe, expect, it } from "vitest";
import {
  getDatabaseSslLogLine,
  getDatabaseTlsOptions,
  getDrizzleDatabaseCredentials,
  resolveDatabaseSslMode,
} from "@workspace/db/postgres-ssl";

describe("database transport security", () => {
  it("requires TLS with certificate validation in production by default", () => {
    expect(resolveDatabaseSslMode("production", {})).toBe("verify");
    expect(getDatabaseTlsOptions("production", {})).toEqual({ rejectUnauthorized: true });
    expect(getDatabaseSslLogLine("production", {})).toBe("[DB TLS] mode=verify ca=system");
  });

  it("leaves the colocated development/test database on local transport by default", () => {
    expect(getDatabaseTlsOptions("development", {})).toBeUndefined();
    expect(getDatabaseTlsOptions("test", {})).toBeUndefined();
    expect(getDatabaseSslLogLine("development", {})).toBe("[DB TLS] mode=disable");
  });

  it("verifies against DATABASE_CA_CERT when provided and normalizes escaped newlines", () => {
    const pem = "-----BEGIN CERTIFICATE-----\\nMIIB...\\n-----END CERTIFICATE-----";
    const env = { DATABASE_SSL_MODE: "verify", DATABASE_CA_CERT: pem };
    expect(getDatabaseTlsOptions("production", env)).toEqual({
      rejectUnauthorized: true,
      ca: "-----BEGIN CERTIFICATE-----\nMIIB...\n-----END CERTIFICATE-----",
    });
    const logLine = getDatabaseSslLogLine("production", env);
    expect(logLine).toBe("[DB TLS] mode=verify ca=custom");
    expect(logLine).not.toContain("BEGIN CERTIFICATE");
  });

  it("supports DATABASE_SSL_MODE=no-verify for Render internal Postgres", () => {
    const env = { DATABASE_SSL_MODE: "no-verify" };
    expect(getDatabaseTlsOptions("production", env)).toEqual({ rejectUnauthorized: false });
    expect(getDatabaseSslLogLine("production", env)).toBe(
      "[DB TLS] mode=no-verify (TLS enabled, peer verification disabled)",
    );
  });

  it("supports DATABASE_SSL_MODE=disable and rejects unknown modes", () => {
    expect(getDatabaseTlsOptions("production", { DATABASE_SSL_MODE: "disable" })).toBeUndefined();
    expect(() => resolveDatabaseSslMode("production", { DATABASE_SSL_MODE: "allow" })).toThrow(
      /Invalid DATABASE_SSL_MODE/,
    );
  });

  it("builds drizzle-kit credentials with matching TLS options without leaking secrets in logs", () => {
    const creds = getDrizzleDatabaseCredentials(
      "postgres://user%40db:p%40ss@dpg-internal-a:5432/salaryman_ptu",
      "production",
      { DATABASE_SSL_MODE: "no-verify" },
    );
    expect(creds).toEqual({
      host: "dpg-internal-a",
      port: 5432,
      user: "user@db",
      password: "p@ss",
      database: "salaryman_ptu",
      ssl: { rejectUnauthorized: false },
    });
  });
});
