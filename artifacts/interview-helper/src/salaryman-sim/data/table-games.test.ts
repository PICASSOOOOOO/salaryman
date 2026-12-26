import { describe, expect, it } from "vitest";
import { chessEnd, movesFor, pickMove, play, startChess, type ChessState } from "./chess";
import { groupOf, houseShot, moving, newShot, rackUp, settle, step, strike, type PoolState } from "./pool";

const count = (s: ChessState, d: number): number => (d === 0 ? 1 : movesFor(s).reduce((n, m) => n + count(play(s, m), d - 1), 0));
const from = (rows: string, turn: "w" | "b", rights = ""): ChessState => ({ board: [...rows.replace(/\//g, "").replace(/\d/g, (d) => ".".repeat(Number(d)))], turn, rights, ep: -1, quiet: 0 });
const rng = (seed: number) => () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

describe("chess table", () => {
  it("knows every legal move (the standard counts)", () => {
    expect([1, 2, 3].map((d) => count(startChess(), d))).toEqual([20, 400, 8902]);
    // castling, pins, en passant and checks all at once
    expect([1, 2].map((d) => count(from("r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R", "w", "KQkq"), d))).toEqual([48, 2039]);
  });
  it("sees mate and stalemate, and takes a mate when it is there", () => {
    expect(chessEnd(from("7k/5KQ1/8/8/8/8/8/8", "b"))).toBe("mate");
    expect(chessEnd(from("7k/5Q2/6K1/8/8/8/8/8", "b"))).toBe("draw");
    const s = from("6k1/5ppp/8/8/8/8/5PPP/r5K1".replace("r5K1", "6K1").replace("8/8/5PPP", "8/r7/5PPP"), "b");
    expect(chessEnd(play(s, pickMove(s, () => 0)!))).toBe("mate");
  });
  it("answers quickly", () => { let s = startChess(); const r = rng(3), t = Date.now(); for (let i = 0; i < 16; i++) s = play(s, pickMove(s, r)!); expect((Date.now() - t) / 16).toBeLessThan(700); });
});

const run = (s: PoolState, angle: number, power: number) => { const shot = newShot(); strike(s.balls, angle, power); let n = 0; while (moving(s.balls) && n++ < 9000) step(s.balls, shot, 1 / 240); expect(n).toBeLessThan(9000); return settle(s, shot); };
describe("pool table", () => {
  it("a break spreads the rack and every ball stays on the table or in a pocket", () => {
    const s = run(rackUp(), 0.01, 1);
    for (const b of s.balls) if (!b.down) { expect(b.x).toBeGreaterThan(-5); expect(b.x).toBeLessThan(205); expect(b.y).toBeGreaterThan(-5); expect(b.y).toBeLessThan(105); }
    expect(s.balls.filter((b) => b.n && Math.hypot(b.x - 155, b.y - 50) > 25).length).toBeGreaterThan(5);
  });
  it("hitting nothing hands over the table; the eight too soon loses", () => {
    expect(settle(rackUp(), newShot())).toMatchObject({ turn: 1, winner: null });
    expect(settle({ ...rackUp(), mine: "solids" }, { sunk: [8], first: 1 }).winner).toBe(1);
    const done = rackUp(); done.mine = "solids"; for (const b of done.balls) if (groupOf(b.n) === "solids") b.down = true;
    expect(settle(done, { sunk: [8], first: 8 }).winner).toBe(0);
    expect(settle(done, { sunk: [8, 0], first: 8 }).winner).toBe(1);
  });
  it("two house players always finish a game", () => {
    for (const seed of [1, 7, 42]) { let s = rackUp(); const r = rng(seed); let shots = 0; while (s.winner === null && shots++ < 250) { const h = shots === 1 ? { angle: 0.01, power: 1 } : houseShot(s, r); s = run(s, h.angle, h.power); } expect(s.winner).not.toBeNull(); }
  });
});
