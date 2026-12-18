import { describe, expect, it, beforeEach, afterEach, vi } from "vitest";
import { allowed, checkOdds, memoLine, rapportOf, resetRapport, tierOf, updateRapport } from "./rapport";
describe("rapport", () => {
  // greetings follow the real clock (late at night they change), so the tests run at midday
  beforeEach(() => { resetRapport(); vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 11, 18, 12, 0, 0)); });
  afterEach(() => vi.useRealTimers());
  it("remembers meetings and feelings", () => {
    expect(memoLine(rapportOf("a"))).toBe("");
    updateRapport("a", (r) => ({ ...r, met: r.met + 1, disp: r.disp + 60, last: Date.now() }));
    expect(tierOf(rapportOf("a").disp)).toBe("close");
    expect(memoLine(rapportOf("a"))).toMatch(/friend|days/);
  });
  it("odds rise with the stat and with liking, intimidation the other way", () => {
    expect(checkOdds("persuade", { brains: 5 }, 0)).toBeGreaterThan(checkOdds("persuade", { brains: 0 }, 0));
    expect(checkOdds("charm", {}, 50)).toBeGreaterThan(checkOdds("charm", {}, -50));
    expect(checkOdds("intimidate", {}, -50)).toBeGreaterThan(checkOdds("intimidate", {}, 50));
  });
  it("conditions gate replies", () => {
    const r = { met: 2, disp: 30, flags: ["x"], last: 0 };
    expect(allowed({ minDisp: 20, flag: "x" }, r)).toBe(true);
    expect(allowed({ notFlag: "x" }, r)).toBe(false);
  });
});
import { dialogueNode } from "./dialogues";
describe("deep conversations", () => {
  it("remembers you, shows odds, offers their story, hides what feelings do not allow", () => {
    const fresh = dialogueNode("shopkeeper", "start", { ask: "Buy", bio: "I came up from the docks." }, { rapport: { met: 0, disp: 0, flags: [], last: 0 }, stats: { brains: 3 } });
    expect(fresh.replies[0].label).toBe("How's your day going?");
    expect(fresh.replies.find((r) => r.tag?.startsWith("PERSUADE"))?.tag).toMatch(/PERSUADE \d+%/);
    const back = dialogueNode("shopkeeper", "start", { ask: "Buy" }, { rapport: { met: 3, disp: 70, flags: ["haggled-today"], last: Date.now() - 4 * 864e5 }, stats: {} });
    expect(back.script.startsWith("There you are")).toBe(true);
    expect(back.replies.some((r) => r.check)).toBe(false);
    const stand = dialogueNode("standoff", "start", { name: "X", why: "Y" }, { rapport: { met: 0, disp: 0, flags: [], last: 0 }, stats: {} });
    expect(stand.replies.some((r) => r.label.startsWith("We've always been good"))).toBe(false);
    expect(stand.replies.filter((r) => r.tag).length).toBe(2);
  });
});
