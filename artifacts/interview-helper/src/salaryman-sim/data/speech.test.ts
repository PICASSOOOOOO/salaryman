import { describe, expect, it } from "vitest";
import { sayOver, speechFor } from "./speech";
describe("speech bubbles", () => {
  it("shows a line for a while, then clears it", () => {
    sayOver("me", "  hello\u0007 there  ");
    expect(speechFor("me")).toBe("hello  there");
    expect(speechFor("me", Date.now() + 20_000)).toBeNull();
  });
  it("caps long lines", () => {
    sayOver("x", "a".repeat(400));
    expect(speechFor("x")!.length).toBe(140);
  });
});
