import { describe, expect, it } from "vitest";

import { shouldPlayIntro, INTRO_LOOPS_UNTIL_BUILDING_COMPLETE } from "./onboarding";
describe("intro loop", () => {
  it("plays every time while the building is unfinished", () => {
    expect(INTRO_LOOPS_UNTIL_BUILDING_COMPLETE).toBe(true);
    expect(shouldPlayIntro({ getItem: () => "1" })).toBe(true);
  });
});
