import { describe, expect, it } from "vitest";
import { routeAccess } from "./app-route-access";

describe("application route access", () => {
  it("opens free features without sign-in", () => {
    for (const path of ["/", "/pablo", "/console", "/tower", "/desktop", "/office", "/1999", "/creative/writer", "/workspace", "/pricing", "/legal/privacy", "/sms-opt-in?source=terms"]) {
      expect(routeAccess(path).kind).toBe("free");
    }
  });

  it("marks paid features with their plan feature", () => {
    expect(routeAccess("/phone")).toEqual({ kind: "paid", featureKey: "phone_system", feature: "CALLL HOME" });
    expect(routeAccess("/phone/dialer")).toMatchObject({ kind: "paid", featureKey: "phone_system" });
    expect(routeAccess("/business/autopilot?cap=field")).toEqual({ kind: "paid", featureKey: "claw_bot", feature: "PABLO PRIME" });
    expect(routeAccess("/phonebook").kind).toBe("free");
    expect(routeAccess("/comms")).toMatchObject({ kind: "paid", featureKey: "phone_system" });
    expect(routeAccess("/pablo/deck")).toMatchObject({ kind: "paid", featureKey: "claw_bot" });
    expect(routeAccess("/cyber-deck")).toMatchObject({ kind: "paid", featureKey: "claw_bot" });
    expect(routeAccess("/pablo").kind).toBe("free");
  });

  it("keeps account-only routes behind sign-in", () => {
    for (const path of ["/settings", "/settings/os", "/onboarding", "/profile/admin", "/profile/admin/tickets", "/profile/moderator"]) {
      expect(routeAccess(path).kind).toBe("account");
    }
  });
});
