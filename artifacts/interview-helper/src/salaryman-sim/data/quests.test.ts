import { describe, expect, it } from "vitest";
import { createWorld } from "../engine/world";
import { nearestWalkable } from "../engine/life";
import { act, newRun, opensAt, QUESTS, REST_MS, stageDone, standingUses, wavesDue, windowLeft, type QuestLog, type Run } from "./quests";
import { loadLobbyFloor, loadTowerFloor } from "../content";
import { reachable } from "../engine/inspection";
import { carExit } from "./core";
const T = 1_800_000_000_000;
/** steps between two spots, doors counted as open */
function steps(w: ReturnType<typeof createWorld>, a: { x: number; y: number }, b: { x: number; y: number }): number {
  const W = w.floor.width, ok = reachable(w, a), d = new Int32Array(W * w.floor.height).fill(-1); let q = [a.y * W + a.x]; d[q[0]] = 0;
  const goal = b.y * W + b.x;
  while (q.length) { const n: number[] = []; for (const i of q) { if (i === goal) return d[i]; for (const j of [i - 1, i + 1, i - W, i + W]) if (ok[j] && d[j] < 0) { d[j] = d[i] + 1; n.push(j); } } q = n; }
  return -1;
}
const worlds = new Map<string, ReturnType<typeof createWorld>>();
const worldOf = (id: string) => { let w = worlds.get(id); if (!w) worlds.set(id, (w = createWorld(id === "01" ? loadLobbyFloor() : loadTowerFloor(id).floor))); return w; };
describe("quests", () => {
  it("every place can be reached, and no window asks for more than a person can run", () => {
    for (const q of QUESTS) for (const s of q.stages) {
      const w = worldOf(s.floor), seen = reachable(w, s.floor[0] === "B" ? { x: 81, y: 14 } : carExit("E1"));
      const spots = s.at.map((p) => { const n = nearestWalkable(w, p.x, p.y, 4); expect(n, `${q.id} ${p.name}`).toBeTruthy(); expect(seen[n!.y * w.floor.width + n!.x], `${q.id} ${p.name}`).toBe(1); return n!; });
      if (s.within) { let far = 0; for (let i = 1; i < spots.length; i++) far += steps(w, spots[i - 1], spots[i]); if (process.env.SHOW) console.log(q.id, s.text, "steps", far, "jog s", (far * 0.16).toFixed(1), "ride s", (far * 0.11).toFixed(1), "window", s.within); expect(far * 0.11).toBeLessThan(s.within + (s.at.length === 2 ? 14 : 12)); }
    }
  }, 60_000);
  it("pay ƒ50,000 and up, and every one is a real chain of steps", () => {
    for (const q of QUESTS) { expect(q.pay).toBeGreaterThanOrEqual(50_000); expect(q.stages.length).toBeGreaterThanOrEqual(4); for (const s of q.stages) { expect(s.at.length).toBeGreaterThan(0); expect(s.limit).toBeGreaterThan(30); } }
  });
  it("doing them too far apart lets the first one slip", () => {
    const q = QUESTS[0], st = q.stages[0]; let r: Run = newRun(q, T);
    r = act(r, { kind: "use", stage: 0, key: "0" }, T); r = act(r, { kind: "use", stage: 0, key: "1" }, T + 10_000);
    expect(windowLeft(st, r, T + 10_000)).toBe(30);
    r = act(r, { kind: "use", stage: 0, key: "2" }, T + 45_000); expect(standingUses(st, r).sort()).toEqual(["1", "2"]); expect(stageDone(st, r)).toBe(false);
    r = act(r, { kind: "use", stage: 0, key: "0" }, T + 46_000); r = act(r, { kind: "use", stage: 0, key: "3" }, T + 47_000); expect(stageDone(st, r)).toBe(true);
  });
  it("runs to the end, and a hold brings wave after wave", () => {
    const q = QUESTS[0]; let r = newRun(q, T);
    for (let i = 0; i < 3; i++) r = act(r, { kind: "next", stage: i }, T + i);
    const st = q.stages[3]; expect(wavesDue(st, r)).toBe(0); let seen = 0;
    for (let k = 1; k <= 30; k++) { r = act(r, { kind: "beat", stage: 3 }, T + k * 2000); expect(wavesDue(st, r)).toBeGreaterThanOrEqual(seen); seen = wavesDue(st, r); }
    expect(seen).toBe(3); expect(stageDone(st, r)).toBe(true); expect(act(r, { kind: "next", stage: 3 }, T).state).toBe("done"); expect(act(r, { kind: "next", stage: 1 }, T)).toBe(r);
  });
  it("one payday every half a day", () => {
    const l: QuestLog = { doneAt: T, done: {}, failedAt: {}, paid: [], run: null };
    expect(opensAt(l, "bad-water", T + 1)).toBe(T + REST_MS); expect(opensAt(l, "bad-water", T + REST_MS + 1)).toBe(0);
  });
});
