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

describe("conversations loop", () => {
  it("answers lead back to the other questions, and anyone can say where they are headed", async () => {
    const { dialogueNode } = await import("./dialogues");
    const start = dialogueNode("security", "start", { where: "Patrol." });
    expect(start.replies.some((r) => r.next === "__where")).toBe(true);
    expect(dialogueNode("security", "__where", { where: "Patrol." }).script).toBe("Patrol.");
    const leaf = dialogueNode("builder", "steady");
    expect(leaf.replies.some((r) => r.next === "start")).toBe(true);
    expect(leaf.replies.some((r) => r.next === null)).toBe(true);
  });
});
