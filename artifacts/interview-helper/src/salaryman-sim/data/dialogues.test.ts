import { describe, expect, it } from "vitest";
import { DIALOGUES, dialogueNode } from "./dialogues";
import { PORTRAITS } from "./portraits";

describe("dialogues", () => {
  it("every reply leads somewhere real, every conversation can end, every portrait exists", () => {
    for (const [key, d] of Object.entries(DIALOGUES)) {
      expect(PORTRAITS[d.portrait], key).toBeDefined();
      expect(d.nodes.start, key).toBeDefined();
      let canEnd = false;
      for (const n of Object.values(d.nodes)) {
        expect(n.replies.length, key).toBeGreaterThan(0);
        for (const r of n.replies) { if (r.next === null) canEnd = true; else if (!r.next.startsWith("__")) expect(d.nodes[r.next], `${key}:${r.next}`).toBeDefined(); }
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
    expect(leaf.replies.some((r) => r.next === "__again")).toBe(true);
    expect(leaf.replies.some((r) => r.next === null)).toBe(true);
  });
});

describe("closing a conversation", () => {
  it("a closing answer says goodbye instead of re-introducing, with a way to leave or ask again", () => {
    const bye = dialogueNode("visitor", "__bye");
    expect(bye.replies.map((r) => r.label)).toEqual(["Leave.", "Actually, one more thing."]);
    const again = dialogueNode("visitor", "__again");
    expect(again.script).not.toBe(dialogueNode("visitor", "start").script);
  });
});
