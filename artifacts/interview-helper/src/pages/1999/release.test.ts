import { describe, expect, it } from "vitest";
import { is1999PtuEnabled } from "./release";

describe("1999 PTU gate", () => {
  it("enables new 1999 features in development and PTU builds only", () => {
    expect(is1999PtuEnabled({ PROD: false })).toBe(true);
    expect(is1999PtuEnabled({ PROD: true, VITE_GAME_RELEASE_CHANNEL: "PTU" })).toBe(true);
    expect(is1999PtuEnabled({ PROD: true })).toBe(false);
    expect(is1999PtuEnabled({ PROD: true, VITE_GAME_RELEASE_CHANNEL: "stable" })).toBe(false);
  });
});
