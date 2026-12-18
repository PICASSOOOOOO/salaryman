import { describe, expect, it } from "vitest";
import { toAccess } from "./staff";
describe("account access", () => {
  it("testers, devs and admins are staff; admins call free", () => {
    expect(toAccess({ isApprovedTester: true }, null)).toEqual({ staff: true, plan: false, prime: false });
    expect(toAccess({ isAdmin: true }, null)).toEqual({ staff: true, plan: true, prime: true });
    expect(toAccess(null, null)).toEqual({ staff: false, plan: false, prime: false });
  });
  it("a paid org plan makes calls free", () => {
    expect(toAccess({}, { allOrgs: [{ organization: { billingPlan: "calll_home" } }] }).plan).toBe(true);
    expect(toAccess({}, { allOrgs: [{ organization: { billingPlan: "free" } }] }).plan).toBe(false);
  });
});
