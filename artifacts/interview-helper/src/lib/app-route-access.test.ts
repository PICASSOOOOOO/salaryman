import { describe, expect, it } from "vitest";
import { requiresAppSignIn, routeAccess } from "./app-route-access";

describe("application route sign-in boundary", () => {
  it("keeps account entry and public information available", () => {
    for (const path of ["/", "/sign-in", "/sign-up", "/pricing", "/alpha", "/pablo", "/pablo/", "/legal/terms", "/legal/privacy", "/updates", "/updates/", "/sms-opt-in", "/sms-opt-in?source=terms", "/sms-disclaimer", "/sms-disclaimer?source=terms"]) {
      expect(requiresAppSignIn(path)).toBe(false);
    }
  });

  it("keeps the Updates page available without sign-in, including trailing slashes", () => {
    expect(routeAccess("/updates").kind).toBe("free");
    expect(routeAccess("/updates/").kind).toBe("free");
  });

  it("opens free features and keeps paid and account routes gated", () => {
    for (const path of ["/", "/console", "/tower", "/desktop", "/office", "/1999", "/creative/writer", "/workspace"]) {
      expect(routeAccess(path).kind).toBe("free");
    }
    expect(routeAccess("/phone").kind).toBe("paid");
    expect(routeAccess("/business/autopilot").kind).toBe("paid");
    expect(routeAccess("/settings").kind).toBe("account");
    expect(routeAccess("/onboarding").kind).toBe("account");
  });
});
