import { describe, expect, it } from "vitest";
import { LINE_MS, broadcastAt, news } from "./radio";

describe("radio", () => {
  it("alternates ads and news, deterministic for a moment", () => {
    const t = Date.UTC(2026, 11, 16, 3, 0, 0);
    const a = broadcastAt(t), b = broadcastAt(t + LINE_MS);
    expect(a).toEqual(broadcastAt(t));
    expect(new Set([a.kind, b.kind])).toEqual(new Set(["ad", "news"]));
    expect(a.line.length).toBeGreaterThan(10);
  });
  it("reports the open suites", () => {
    expect(news(Date.UTC(2026, 11, 16)).some((l) => l.includes("floor seven"))).toBe(true);
  });
});
