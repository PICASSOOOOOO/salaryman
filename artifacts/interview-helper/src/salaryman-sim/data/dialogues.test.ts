import { describe, expect, it } from "vitest";
import { DIALOGUES } from "./dialogues";
import { PORTRAITS } from "./portraits";

describe("dialogues", () => {
  it("every reply leads somewhere real, every conversation can end, every portrait exists", () => {
    for (const [key, d] of Object.entries(DIALOGUES)) {
      expect(PORTRAITS[d.portrait], key).toBeDefined();
      expect(d.nodes.start, key).toBeDefined();
      let canEnd = false;
      for (const n of Object.values(d.nodes)) {
        expect(n.replies.length, key).toBeGreaterThan(0);
        for (const r of n.replies) { if (r.next === null) canEnd = true; else expect(d.nodes[r.next], `${key}:${r.next}`).toBeDefined(); }
      }
      expect(canEnd, key).toBe(true);
    }
  });
});
