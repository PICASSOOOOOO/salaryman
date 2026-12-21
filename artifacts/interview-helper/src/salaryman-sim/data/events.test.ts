import { describe, expect, it } from "vitest";
import { eventFor, eventNow, eventPrice, haulBoost, nextEvent } from "./events";

describe("tower events", () => {
  it("are the same for everyone and fit inside their block", () => {
    const t = Date.UTC(2026, 11, 21, 6, 0);
    for (let i = 0; i < 40; i++) {
      const now = t + i * 3_600_000;
      const a = eventFor(now), b = eventFor(now);
      expect(a).toEqual(b);
      if (a) expect(a.end - a.start).toBeLessThanOrEqual(60 * 60_000);
    }
  });
  it("discounts only the event's shop and boosts crates only in a rush", () => {
    const t = Date.UTC(2026, 11, 21, 0, 0);
    let saw = 0;
    for (let m = 0; m < 3 * 24 * 60; m += 5) {
      const now = t + m * 60_000, e = eventNow(now);
      if (!e) { expect(haulBoost(now)).toBe(1); continue; }
      saw++;
      if (e.shop) { expect(eventPrice(e.shop, now)).toBeLessThan(1); expect(eventPrice("Banco Ombra", now)).toBe(1); }
      if (e.kind === "rush") expect(haulBoost(now)).toBe(2);
    }
    expect(saw).toBeGreaterThan(0);
    expect(nextEvent(t)).not.toBeNull();
  });
});
