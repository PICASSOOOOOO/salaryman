import { describe, expect, it } from "vitest";
import { TIES } from "./social";
import { friendChats } from "./friend-chat";

describe("friend chats", () => {
  const f = TIES.find((e) => e.tie === "friend")!;
  const body = (id: string, x: number) => ({ id: `life:${id}`, kind: "npc", x, y: 10, pose: "stand" });
  it("friends standing close trade lines once an hour", () => {
    const last = new Map<string, number>();
    const got = friendChats([body(f.a, 10), body(f.b, 11)], 1_000_000, last, 9);
    expect(got.length).toBe(1);
    expect(got[0].first.length).toBeGreaterThan(0);
    expect(friendChats([body(f.a, 10), body(f.b, 11)], 1_000_000 + 60_000, last, 9).length).toBe(0);
  });
  it("too far apart, nothing", () => {
    expect(friendChats([body(f.a, 10), body(f.b, 14)], 1, new Map(), 9).length).toBe(0);
  });
});
