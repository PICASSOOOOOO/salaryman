import { describe, expect, it } from "vitest";
import { LINE_MS, RADIO_RANGE, RADIO_TILE, broadcastAt, news, radioLoudness } from "./radio";

describe("radio", () => {
  it("alternates ads and news, deterministic for a moment", () => {
    const t = Date.UTC(2026, 11, 16, 3, 0, 0);
    const a = broadcastAt(t), b = broadcastAt(t + LINE_MS);
    expect(a).toEqual(broadcastAt(t));
    expect(new Set([a.kind, b.kind])).toEqual(new Set(["ad", "news"]));
    expect(a.line.length).toBeGreaterThan(10);
  });
  it("reports the open suites", () => {
    expect(news(Date.UTC(2026, 11, 16)).some((l) => l.includes("SHADOW SPACE"))).toBe(true);
  });
  it("is loudest beside the radio, quieter with distance, silent far off or upstairs", () => {
    const { floorId: f, x, y } = RADIO_TILE;
    expect(radioLoudness(f, x, y)).toBe(1);
    expect(radioLoudness(f, x - 3, y)).toBeGreaterThan(radioLoudness(f, x - 8, y));
    expect(radioLoudness(f, x - RADIO_RANGE, y)).toBe(0);
    expect(radioLoudness("B1", x, y)).toBe(0);
    expect(radioLoudness("02", x, y)).toBe(1);
  });
});
