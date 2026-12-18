import { describe, expect, it } from "vitest";
import { feudScenes } from "./feud-scenes";
import { TIES } from "./social";
import { ROSTER } from "./roster";

const body = (id: string, x: number, y: number) => ({ id: `life:${id}`, kind: "npc", x, y, pose: "stand" });
describe("feuds you can see", () => {
  const e = TIES.find((t) => t.tie === "enemy")!;
  it("enemies close by square up, once an hour", () => {
    const last = new Map<string, number>();
    const s = feudScenes([body(e.a, 10, 10), body(e.b, 12, 10)], 1000, last, new Map());
    expect(s).toHaveLength(1);
    expect(feudScenes([body(e.a, 10, 10), body(e.b, 12, 10)], 2000, last, new Map())).toHaveLength(0);
  });
  it("far apart, nothing", () => {
    expect(feudScenes([body(e.a, 10, 10), body(e.b, 30, 10)], 1000, new Map(), new Map())).toHaveLength(0);
  });
  it("a grudge starts it, and a coworker steps in", () => {
    const v = ROSTER.find((n) => ROSTER.filter((m) => m.unitId === n.unitId).length > 2)!;
    const mate = ROSTER.find((n) => n.unitId === v.unitId && n.id !== v.id)!;
    const a = ROSTER.find((n) => n.unitId !== v.unitId)!;
    const g = new Map([[a.id, new Map([[v.id, 1]])]]);
    const s = feudScenes([body(a.id, 10, 10), body(v.id, 11, 10), { ...body(mate.id, 15, 10), npcPath: [1] }], 1000, new Map(), g);
    expect(s[0].first.length).toBeGreaterThan(0);
    expect(s[0].lookout?.body.id).toBe(`life:${mate.id}`);
  });
});

import { escalationFor } from "./feud-scenes";
describe("feud escalation", () => {
  it("is rare and less likely with a lookout", () => {
    let alone = 0, watched = 0;
    for (let i = 0; i < 4000; i++) { if (escalationFor(`p${i}`, false)) alone++; if (escalationFor(`p${i}`, true)) watched++; }
    expect(alone / 4000).toBeGreaterThan(0.15); expect(alone / 4000).toBeLessThan(0.35);
    expect(watched).toBeLessThan(alone);
  });
});
