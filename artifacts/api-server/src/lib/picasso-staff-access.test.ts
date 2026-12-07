import { afterEach, describe, expect, it, vi } from "vitest";
import {
  isOwnerEmail,
  isPicassoOrgEmployeeEmail,
  isPicassoOrgMemberEmail,
  isPlatformAdminEmail,
} from "./plan";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Picasso staff access", () => {
  it("grants the named account platform-admin and owner feature access", () => {
    vi.stubEnv("OWNER_EMAILS", "");
    vi.stubEnv("SALARYMAN_FREE_FEATURE_EMAILS", "");

    expect(isOwnerEmail("PAMW.InnerlightHealth@gmail.com")).toBe(true);
    expect(isPlatformAdminEmail("pamw.innerlighthealth@gmail.com")).toBe(true);
    expect(isPicassoOrgEmployeeEmail("pamw.innerlighthealth@gmail.com")).toBe(true);
    expect(isPicassoOrgMemberEmail("pamw.innerlighthealth@gmail.com")).toBe(false);
  });

  it("keeps the existing Picasso owner account authorized", () => {
    vi.stubEnv("OWNER_EMAILS", "");
    vi.stubEnv("SALARYMAN_FREE_FEATURE_EMAILS", "");

    expect(isOwnerEmail("pamwarrenhealth@gmail.com")).toBe(true);
    expect(isPlatformAdminEmail("pamwarrenhealth@gmail.com")).toBe(true);
  });
});
