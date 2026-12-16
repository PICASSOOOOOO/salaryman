import { describe, expect, it } from "vitest";
import { parseSave, SAVE_KEY, writeSave, loadSave, type SaveGame } from "./save";

const base: SaveGame = { v: 1, character: "girl", cash: 12, bank: 340, debt: 0, plan: null, stamina: 14, voucher: 5, savedAt: 1 };
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

describe("save game", () => {
  it("round-trips", () => {
    const s = mem(); writeSave(base, s);
    expect(loadSave(s)).toEqual({ ...base, employment: null, origin: null, lease: null, bed: null, built: [], job: null, lockUntil: null, granted: false, grantFiat: 0, gold: 0, credit: 680, xp: 0, artificial: 0, freeHeart: false, body: undefined, deaths: 0, extra: undefined, bag: [], pockets: undefined });
  });
  it("keeps the chosen org and title", () => {
    const s = mem(); writeSave({ ...base, employment: { orgId: 1, orgName: "Picasso AI LLC", title: "CEO" } }, s);
    expect(loadSave(s)?.employment).toEqual({ orgId: 1, orgName: "Picasso AI LLC", title: "CEO" });
  });
  it("rejects garbage and unknown versions", () => {
    expect(parseSave("nope")).toBeNull();
    expect(parseSave(JSON.stringify({ ...base, v: 2 }))).toBeNull();
    expect(parseSave(JSON.stringify({ ...base, character: "cat" }))).toBeNull();
    expect(parseSave(null)).toBeNull();
  });
  it("clamps bad numbers instead of trusting them", () => {
    const r = parseSave(JSON.stringify({ ...base, stamina: 999, cash: -5, bank: "lots" }))!;
    expect(r.stamina).toBe(20);
    expect(r.cash).toBe(0);
    expect(r.bank).toBe(0);
  });
  it("keeps an active plan and drops an empty one", () => {
    const plan = { balance: 500, principal: 400, aprBps: 1800, installment: 130, term: 4, paid: 0, missed: 1, nextDueAt: 99 };
    expect(parseSave(JSON.stringify({ ...base, plan }))!.plan).toEqual(plan);
    expect(parseSave(JSON.stringify({ ...base, plan: { ...plan, balance: 0 } }))!.plan).toBeNull();
  });
  it("uses the documented key", () => { expect(SAVE_KEY).toBe("salaryman.sim.save"); });
});

describe("save lease", () => {
  it("keeps a valid lease and drops an unknown suite", () => {
    const s = mem(); writeSave({ ...base, lease: { slotId: "07-01", startedAt: 1, paidThrough: 2, arrears: 0 } }, s);
    expect(loadSave(s)?.lease?.slotId).toBe("07-01");
    expect(parseSave(JSON.stringify({ ...base, lease: { slotId: "99-99" } }))?.lease).toBeNull();
  });
});

describe("bed tie", () => {
  it("keeps where you slept and drops junk", () => {
    const s = mem();
    writeSave({ ...base, bed: { floorId: "02", x: 10, y: 20 } }, s);
    expect(loadSave(s)?.bed).toEqual({ floorId: "02", x: 10, y: 20 });
    const t = mem();
    writeSave({ ...base, bed: { floorId: "../x", x: 1, y: 1 } }, t);
    expect(loadSave(t)?.bed).toBeNull();
  });
});
