import { describe, expect, it } from "vitest";
import { parseEmployment, toEmployments } from "./employment";

describe("employment", () => {
  it("lists each org once with the member title, falling back to the role", () => {
    const list = toEmployments({
      allOrgs: [
        { membership: { role: "owner", title: "CEO" }, organization: { id: 1, name: "Picasso AI LLC" } },
        { membership: { role: "manager" }, organization: { id: 2, name: "Medicare Club" } },
        { membership: { role: "owner" }, organization: { id: 2, name: "Medicare Club" } },
        { membership: { role: "owner" }, organization: null },
      ],
    });
    expect(list).toEqual([
      { orgId: 1, orgName: "Picasso AI LLC", title: "CEO" },
      { orgId: 2, orgName: "Medicare Club", title: "Manager" },
    ]);
  });
  it("survives junk", () => {
    expect(toEmployments(null)).toEqual([]);
    expect(toEmployments({ allOrgs: "x" })).toEqual([]);
    expect(parseEmployment({ orgId: "a" })).toBeNull();
    expect(parseEmployment({ orgId: 3, orgName: "X" })).toEqual({ orgId: 3, orgName: "X", title: "Team Member" });
  });
});
