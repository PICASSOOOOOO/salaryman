import { describe, expect, it } from "vitest";
import {
  extractVerifiedClerkProfile,
  getClerkAuthConfig,
  isClerkAuthConfigured,
  resolveAuthProvider,
} from "./clerk-auth";

describe("external clerk auth helpers", () => {
  it("defaults to replit auth when REPL_ID is set even if Clerk keys are present", () => {
    expect(
      resolveAuthProvider({
        REPL_ID: "repl-123",
        CLERK_PUBLISHABLE_KEY: "pk_test_abc",
        CLERK_SECRET_KEY: "sk_test_xyz",
      }),
    ).toBe("replit");
  });

  it("auto-selects clerk off Replit when REPL_ID is absent and Clerk keys are set", () => {
    expect(
      resolveAuthProvider({
        CLERK_PUBLISHABLE_KEY: "pk_live_abc",
        CLERK_SECRET_KEY: "sk_live_xyz",
      }),
    ).toBe("clerk");
  });

  it("honors explicit AUTH_PROVIDER and rejects invalid values", () => {
    expect(resolveAuthProvider({ AUTH_PROVIDER: "clerk", REPL_ID: "repl-123" })).toBe("clerk");
    expect(
      resolveAuthProvider({
        AUTH_PROVIDER: "replit",
        CLERK_PUBLISHABLE_KEY: "pk_live_abc",
        CLERK_SECRET_KEY: "sk_live_xyz",
      }),
    ).toBe("replit");
    expect(() => resolveAuthProvider({ AUTH_PROVIDER: "okta" })).toThrow(/Invalid AUTH_PROVIDER/);
  });

  it("validates required Clerk keys without leaking them", () => {
    expect(isClerkAuthConfigured({ CLERK_PUBLISHABLE_KEY: "pk_live_1" })).toBe(false);
    expect(() => getClerkAuthConfig({ CLERK_PUBLISHABLE_KEY: "pk_live_1" })).toThrow(
      /CLERK_SECRET_KEY/,
    );
    expect(
      getClerkAuthConfig({
        CLERK_PUBLISHABLE_KEY: " pk_live_1 ",
        CLERK_SECRET_KEY: " sk_live_2 ",
      }),
    ).toEqual({
      publishableKey: "pk_live_1",
      secretKey: "sk_live_2",
    });
  });

  it("extracts verified primary email and ignores unverified emails", () => {
    const verified = extractVerifiedClerkProfile({
      id: "user_123",
      firstName: "Ada",
      lastName: "Lovelace",
      imageUrl: "https://img.clerk.com/ada.png",
      username: "ada",
      primaryEmailAddressId: "ea_2",
      emailAddresses: [
        { id: "ea_1", emailAddress: "other@example.com", verification: { status: "verified" } },
        { id: "ea_2", emailAddress: "Ada@Example.com", verification: { status: "verified" } },
      ] as never,
    });
    expect(verified).toEqual({
      clerkUserId: "user_123",
      email: "ada@example.com",
      emailVerified: true,
      firstName: "Ada",
      lastName: "Lovelace",
      profileImageUrl: "https://img.clerk.com/ada.png",
      username: "ada",
    });

    const unverified = extractVerifiedClerkProfile({
      id: "user_456",
      firstName: null,
      lastName: null,
      imageUrl: "",
      username: null,
      primaryEmailAddressId: "ea_1",
      emailAddresses: [
        { id: "ea_1", emailAddress: "unverified@example.com", verification: { status: "unverified" } },
      ] as never,
    });
    expect(unverified.email).toBeNull();
    expect(unverified.emailVerified).toBe(false);
  });
});
