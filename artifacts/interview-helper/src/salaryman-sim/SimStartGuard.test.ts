import { describe, expect, it } from "vitest";
import { describeStartProblem } from "./SimStartGuard";

describe("describeStartProblem", () => {
  it("shows the last three errors", () => {
    expect(describeStartProblem(["a", "b", "c", "d"], true)).toBe("b\nc\nd");
  });
  it("names missing graphics", () => {
    expect(describeStartProblem([], false)).toContain("WebGL");
  });
  it("still says something with no clues", () => {
    expect(describeStartProblem([], true)).toContain("did not appear");
  });
});
