import { describe, expect, it } from "vitest";
import { cleanEmail, describePasskeyError } from "./auth-input";

describe("cleanEmail", () => {
  it("repairs a doubled domain and lowercases", () => {
    expect(cleanEmail("ALEJANDRODUONG@GMAIL.COM@GMAIL.COM")).toBe("alejandroduong@gmail.com");
  });
  it("trims and removes spaces", () => {
    expect(cleanEmail("  A B@Example.com ")).toBe("ab@example.com");
  });
  it("leaves a normal address alone", () => {
    expect(cleanEmail("pam@example.com")).toBe("pam@example.com");
  });
  it("does not guess when the extra parts differ", () => {
    expect(cleanEmail("a@b.com@c.com")).toBe("a@b.com@c.com");
  });
});

describe("describePasskeyError", () => {
  it("never shows the raw browser text or link", () => {
    const err = Object.assign(new Error("The operation either timed out or was not allowed. See: https://www.w3.org/TR/webauthn-2/#sctn-privacy-considerations-client."), { name: "NotAllowedError" });
    const text = describePasskeyError(err, "sign-in");
    expect(text).not.toMatch(/https?:/);
    expect(text).toMatch(/email code/i);
  });
  it("keeps a plain server message", () => {
    expect(describePasskeyError(new Error("No passkey found for this account."), "sign-in")).toBe("No passkey found for this account.");
  });
  it("offers to continue when setup is cancelled", () => {
    expect(describePasskeyError(Object.assign(new Error("x"), { name: "NotAllowedError" }), "setup")).toMatch(/continue without a passkey/i);
  });
});
