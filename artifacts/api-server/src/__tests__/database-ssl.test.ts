import { describe, expect, it } from "vitest";
import { getDatabaseTlsOptions } from "@workspace/db/postgres-ssl";

describe("database transport security", () => {
  it("requires TLS with certificate validation in production", () => {
    expect(getDatabaseTlsOptions("production")).toEqual({ rejectUnauthorized: true });
  });

  it("leaves the colocated development database on its supported local transport", () => {
    expect(getDatabaseTlsOptions("development")).toBeUndefined();
    expect(getDatabaseTlsOptions("test")).toBeUndefined();
  });
});
