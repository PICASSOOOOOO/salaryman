import { describe, expect, it } from "vitest";
import { towerNews, type FeudState } from "./feuds";

const s = (log: FeudState["log"]): FeudState => ({ dead: new Map(), grudges: new Map(), closed: new Map(), log });
const inc = (day: number, hour: number, kind: any) => ({ day, hour, by: "a", victim: "b", kind, story: `${kind}@${day}`, grudge: false });

describe("towerNews", () => {
  it("lists recent incidents newest first, without plain arguments", () => {
    const n = towerNews(s([inc(1, 3, "robbed"), inc(5, 2, "beat"), inc(5, 4, "words"), inc(6, 1, "killed")]), 6);
    expect(n.map((i) => i.story)).toEqual(["killed@6", "beat@5"]);
  });
  it("caps the list", () => {
    const log = Array.from({ length: 20 }, (_, k) => inc(6, k, "robbed"));
    expect(towerNews(s(log), 6, 3, 5)).toHaveLength(5);
  });
});
