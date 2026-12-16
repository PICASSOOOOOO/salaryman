import { describe, expect, it } from "vitest";
import { ROSTER } from "./roster";
import { TIES, buildTies, gossipRound, knows, knowsJob, listeners, newMinds, rivalUnits, tell, tiesOf, tieBetween, whatTheySayAbout, type Fact } from "./social";

const fact: Fact = { id: "f1", about: ROSTER[10].id, text: "was seen leaving the vault early", kind: "scandal", negative: true };

describe("ties", () => {
  it("is stable and has all kinds of tie", () => {
    expect(buildTies().length).toBe(TIES.length);
    for (const t of ["friend", "enemy", "family", "former-colleague", "rival"]) expect(TIES.some((e) => e.tie === t)).toBe(true);
  });
  it("gives everyone at least one friend", () => {
    for (const n of ROSTER) expect(tiesOf(n.id).some((e) => e.tie === "friend")).toBe(true);
  });
  it("makes same-trade units rivals, and their bosses rivals too", () => {
    expect(rivalUnits("04-antique", "05-antique")).toBe(true);
    expect(rivalUnits("04-antique", "03-tea")).toBe(false);
    expect(TIES.filter((e) => e.tie === "rival").length).toBeGreaterThan(5);
  });
});

describe("knowing", () => {
  it("knows a job only through the unit, family, friends or old workplace", () => {
    const a = ROSTER.find((n) => n.unitId === "03-tea" && n.rank === "manager")!;
    const mate = ROSTER.find((n) => n.unitId === "03-tea" && n.rank === "shift-lead")!;
    expect(knowsJob(a.id, mate.id)).toBe(true);
    const strangers = ROSTER.filter((n) => n.unitId !== a.unitId && !tieBetween(a.id, n.id));
    expect(strangers.length).toBeGreaterThan(100);
    expect(knowsJob(a.id, strangers[0].id)).toBe(false);
  });
});

describe("gossip", () => {
  it("spreads only along ties, so a stranger does not hear it in the first round", () => {
    const start = ROSTER[3].id;
    const minds = newMinds();
    tell(minds, start, fact);
    const reach = new Set(listeners(start, fact));
    gossipRound(minds, 1);
    for (const n of ROSTER) if (knows(minds, n.id, fact.id) && n.id !== start) expect(reach.has(n.id)).toBe(true);
  });
  it("gets less accurate with every retelling and eventually reaches many people", () => {
    const minds = newMinds();
    tell(minds, ROSTER[3].id, fact);
    for (let r = 1; r <= 8; r++) gossipRound(minds, r);
    const heard = [...minds.values()].map((m) => m.get("f1")!).filter(Boolean);
    expect(heard.length).toBeGreaterThan(20);
    expect(Math.max(...heard.map((h) => h.hops))).toBeGreaterThan(1);
    expect(heard.find((h) => h.hops >= 2)!.accuracy).toBeLessThan(0.8);
  });
  it("lets enemies hear bad news but not good news", () => {
    const e = TIES.find((x) => x.tie === "enemy")!;
    const good = { ...fact, id: "g", negative: false };
    expect(listeners(e.a, fact)).toContain(e.b);
    expect(listeners(e.a, good)).not.toContain(e.b);
  });
  it("says only what the speaker would know", () => {
    const minds = newMinds();
    const stranger = ROSTER.find((n) => n.unitId === "06-flower-shop")!;
    const subject = ROSTER.find((n) => n.unitId === "B1-trash" && n.rank === "manager")!;
    expect(whatTheySayAbout(minds, stranger.id, subject.id)).toEqual([]);
    tell(minds, stranger.id, { id: "x", about: subject.id, text: "cheats at cards", kind: "secret", negative: true }, 0.9);
    expect(whatTheySayAbout(minds, stranger.id, subject.id)).toEqual(["cheats at cards"]);
  });
});
