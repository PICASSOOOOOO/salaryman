import { describe, expect, it } from "vitest";
import { raidThisHour, raidThreat } from "./raids";
import { burglaryHaul } from "./raids";

describe("firebombs", () => {
  it("nobody comes for a player with no enemies", () => {
    expect(raidThreat({ yakuza: 0, citizens: 10, tier: "KNOWN", offenses: 0 })).toBeNull();
  });
  it("war with the family is the biggest threat", () => {
    const t = raidThreat({ yakuza: -70, citizens: -40, tier: "NOBODY", offenses: 2 });
    expect(t?.by).toBe("family");
    expect(t!.chance).toBeLessThanOrEqual(0.4);
  });
  it("a big house draws a rival business", () => {
    expect(raidThreat({ yakuza: 0, citizens: 0, tier: "POWERFUL", offenses: 0 })?.by).toBe("rival");
  });
  it("the same hour gives the same answer", () => {
    expect(raidThisHour("k", 100, 0.3)).toBe(raidThisHour("k", 100, 0.3));
    const hits = Array.from({ length: 2000 }, (_, h) => raidThisHour("k", h, 0.2)).filter(Boolean).length;
    expect(hits).toBeGreaterThan(300);
    expect(hits).toBeLessThan(500);
  });
});

describe("burglars", () => {
  it("take the two dearest things they can carry, one if there is a safe, never the desks", () => {
    const p = ["desk", "tv", "stereo", "lamp", "wall"].map((type) => ({ type }));
    expect(burglaryHaul(p).map((x) => x.type)).toEqual(["stereo", "tv"]);
    expect(burglaryHaul([...p, { type: "safe" }])).toHaveLength(1);
    expect(burglaryHaul([{ type: "desk" }])).toEqual([]);
  });
});
