import { beforeEach, describe, expect, it } from "vitest";
import { act, answer, invite, invitesFor, leave, partyOf, PARTY_MAX, QUEST_MIN_MS, resetParties, startQuest, touch } from "../lib/sim-party";
const P = (id: string) => ({ id, name: id.toUpperCase() }), T = 1_800_000_000_000;
const two = () => { const p = invite("c", P("a"), P("b"), T).party!; answer(p.id, P("b"), true, T); return p; };
beforeEach(resetParties);
describe("parties", () => {
  it("asks, joins, caps at four, and passes the lead on", () => {
    const p = invite("c", P("a"), P("b"), T).party!;
    expect(invitesFor("b", T)).toHaveLength(1); expect(answer(p.id, P("b"), true, T).party?.members).toHaveLength(2);
    for (const x of ["d", "e"]) { invite("c", P("b"), P(x), T); answer(p.id, P(x), true, T); }
    expect(p.members).toHaveLength(PARTY_MAX); expect(invite("c", P("a"), P("f"), T).error).toBeTruthy();
    leave("a"); expect(p.leader).toBe("b"); expect(partyOf("a")).toBeNull();
  });
  it("an invitation runs out, and strangers can't walk in", () => {
    const p = invite("c", P("a"), P("b"), T).party!;
    expect(answer(p.id, P("z"), true, T).error).toBeTruthy(); expect(answer(p.id, P("b"), true, T + 999_999).error).toBeTruthy();
  });
  it("only the leader starts, and anyone's step counts for all, once", () => {
    const p = two(); expect(startQuest("b", "q", 2, T).error).toBeTruthy(); startQuest("a", "q", 2, T);
    act("b", { kind: "use", stage: 0, key: "0" }, T + 5); expect(p.run!.used["0"]).toBe(T + 5);
    act("a", { kind: "next", stage: 0 }, T + 10); expect(act("b", { kind: "next", stage: 0 }, T + 11).changed).toBe(false); expect(p.run!.stage).toBe(1);
    act("a", { kind: "beat", stage: 1 }, T + 3000); act("b", { kind: "beat", stage: 1 }, T + 3100); expect(p.run!.held).toBe(2);
    expect(act("a", { kind: "next", stage: 1 }, T + 4000).changed).toBe(false); // too fast to be real
    act("a", { kind: "next", stage: 1 }, T + QUEST_MIN_MS + 1); expect(p.run!.state).toBe("done"); expect(p.run!.roster).toEqual(["a", "b"]);
  });
  it("whoever leaves or vanishes is off the roster", () => {
    const p = two(); startQuest("a", "q", 3, T); touch("a", T + 170_000); touch("a", T + 200_000);
    expect(p.members.map((m) => m.userId)).toEqual(["a"]); expect(p.run!.roster).toEqual(["a"]);
  });
});
