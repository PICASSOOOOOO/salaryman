/**
 * Chess for the chess table: the full rules and an opponent quick enough for a phone.
 * Board: 64 squares, a8 = 0, h1 = 63. Upper case is white (you), lower case is black.
 */
export type Color = "w" | "b";
export type Move = { from: number; to: number; promo?: "Q"; castle?: "K" | "Q"; ep?: boolean };
export type ChessState = { board: string[]; turn: Color; /** castling still allowed, e.g. "KQkq" */ rights: string; ep: number; /** half moves since a capture or a pawn move */ quiet: number };

export const startChess = (): ChessState => ({ board: [..."rnbqkbnrpppppppp", ...Array(32).fill("."), ..."PPPPPPPPRNBQKBNR"], turn: "w", rights: "KQkq", ep: -1, quiet: 0 });
export const colorOf = (p: string): Color | null => (p === "." ? null : p === p.toUpperCase() ? "w" : "b");
const other = (c: Color): Color => (c === "w" ? "b" : "w");
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]], LINE = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const KNIGHT = [[1, 2], [2, 1], [-1, 2], [-2, 1], [1, -2], [2, -1], [-1, -2], [-2, -1]];
const at = (x: number, y: number) => (x < 0 || y < 0 || x > 7 || y > 7 ? -1 : y * 8 + x);

/** Is this square hit by anyone of that color? */
export function attacked(b: string[], sq: number, by: Color): boolean {
  const x = sq % 8, y = sq >> 3, is = (i: number, kinds: string) => i >= 0 && colorOf(b[i]) === by && kinds.includes(b[i].toLowerCase());
  const back = by === "w" ? 1 : -1;
  if (is(at(x - 1, y + back), "p") || is(at(x + 1, y + back), "p")) return true;
  if (KNIGHT.some(([dx, dy]) => is(at(x + dx, y + dy), "n"))) return true;
  if ([...DIAG, ...LINE].some(([dx, dy]) => is(at(x + dx, y + dy), "k"))) return true;
  for (const [dirs, kinds] of [[DIAG, "bq"], [LINE, "rq"]] as const) for (const [dx, dy] of dirs) {
    for (let k = 1; ; k++) { const i = at(x + dx * k, y + dy * k); if (i < 0) break; if (b[i] !== ".") { if (is(i, kinds)) return true; break; } }
  }
  return false;
}
export const inCheck = (s: ChessState, c: Color = s.turn) => attacked(s.board, s.board.indexOf(c === "w" ? "K" : "k"), other(c));

export function play(s: ChessState, m: Move): ChessState {
  const board = s.board.slice(), p = board[m.from], took = board[m.to] !== "." || !!m.ep, pawn = p.toLowerCase() === "p";
  board[m.to] = m.promo ? (s.turn === "w" ? "Q" : "q") : p; board[m.from] = ".";
  if (m.ep) board[m.to + (s.turn === "w" ? 8 : -8)] = ".";
  if (m.castle) { const row = m.from - 4, [a, z] = m.castle === "K" ? [7, 5] : [0, 3]; board[row + z] = board[row + a]; board[row + a] = "."; }
  let rights = s.rights;
  for (const [sq, r] of [[60, "KQ"], [63, "K"], [56, "Q"], [4, "kq"], [7, "k"], [0, "q"]] as const) if (m.from === sq || m.to === sq) for (const c of r) rights = rights.replace(c, "");
  return { board, turn: other(s.turn), rights, ep: pawn && Math.abs(m.to - m.from) === 16 ? (m.from + m.to) / 2 : -1, quiet: took || pawn ? 0 : s.quiet + 1 };
}

export function movesFor(s: ChessState, capturesOnly = false): Move[] {
  const { board: b, turn: me } = s, out: Move[] = [];
  const add = (m: Move) => { if (!inCheck(play(s, m), me)) out.push(m); };
  for (let from = 0; from < 64; from++) {
    if (colorOf(b[from]) !== me) continue;
    const x = from % 8, y = from >> 3, k = b[from].toLowerCase();
    if (k === "p") {
      const d = me === "w" ? -1 : 1, last = me === "w" ? 0 : 7, promo = y + d === last ? ("Q" as const) : undefined;
      const one = at(x, y + d);
      if ((!capturesOnly || promo) && one >= 0 && b[one] === ".") {
        add({ from, to: one, promo });
        const two = at(x, y + 2 * d);
        if (!capturesOnly && y === (me === "w" ? 6 : 1) && b[two] === ".") add({ from, to: two });
      }
      for (const dx of [-1, 1]) { const i = at(x + dx, y + d); if (i < 0) continue; if (colorOf(b[i]) === other(me)) add({ from, to: i, promo }); else if (i === s.ep) add({ from, to: i, ep: true }); }
      continue;
    }
    const far = k === "b" || k === "r" || k === "q", dirs = k === "n" ? KNIGHT : k === "b" ? DIAG : k === "r" ? LINE : [...DIAG, ...LINE];
    for (const [dx, dy] of dirs) for (let n = 1; ; n++) {
      const i = at(x + dx * n, y + dy * n);
      if (i < 0 || colorOf(b[i]) === me) break;
      if (b[i] !== "." || !capturesOnly) add({ from, to: i });
      if (b[i] !== "." || !far) break;
    }
    if (k === "k" && !capturesOnly && !inCheck(s)) for (const side of ["K", "Q"] as const) {
      if (!s.rights.includes(me === "w" ? side : side.toLowerCase())) continue;
      const clear = side === "K" ? [1, 2] : [-1, -2, -3], walk = side === "K" ? 1 : -1;
      if (clear.every((d) => b[from + d] === ".") && !attacked(b, from + walk, other(me))) add({ from, to: from + 2 * walk, castle: side });
    }
  }
  return out;
}

export type ChessEnd = "mate" | "draw" | null;
export function chessEnd(s: ChessState): ChessEnd {
  if (!movesFor(s).length) return inCheck(s) ? "mate" : "draw";
  const left = s.board.filter((p) => p !== "." && p.toLowerCase() !== "k");
  return s.quiet >= 100 || !left.length || (left.length === 1 && "bn".includes(left[0].toLowerCase())) ? "draw" : null;
}

const WORTH: Record<string, number> = { p: 100, n: 320, b: 330, r: 500, q: 900, k: 0 };
/** The position in points for whoever is to move: material, a pull to the middle, pawns that get on with it. */
function worth(s: ChessState): number {
  let v = 0;
  for (let i = 0; i < 64; i++) {
    const p = s.board[i]; if (p === ".") continue;
    const k = p.toLowerCase(), w = colorOf(p) === "w", x = i % 8, y = i >> 3, mid = 3.5 - Math.max(Math.abs(x - 3.5), Math.abs(y - 3.5));
    const pull = k === "p" ? (w ? 6 - y : y - 1) * 7 + mid * 5 : k === "k" ? -mid * 12 : k === "q" ? mid * 3 : mid * 11;
    v += (w ? 1 : -1) * (WORTH[k] + pull);
  }
  return s.turn === "w" ? v : -v;
}
const order = (s: ChessState, ms: Move[]) => ms.sort((a, b) => gain(s, b) - gain(s, a));
const gain = (s: ChessState, m: Move) => (s.board[m.to] === "." ? 0 : WORTH[s.board[m.to].toLowerCase()] * 10 - WORTH[s.board[m.from].toLowerCase()] + 1) + (m.promo ? 9000 : 0);
function look(s: ChessState, depth: number, a: number, b: number, extra: number): number {
  if (depth <= 0) {
    const still = worth(s);
    if (still >= b || extra <= 0) return still;
    a = Math.max(a, still);
    for (const m of order(s, movesFor(s, true))) { a = Math.max(a, -look(play(s, m), 0, -b, -a, extra - 1)); if (a >= b) break; }
    return a;
  }
  const ms = movesFor(s);
  if (!ms.length) return inCheck(s) ? -100000 - depth : 0;
  for (const m of order(s, ms)) { a = Math.max(a, -look(play(s, m), depth - 1, -b, -a, extra)); if (a >= b) break; }
  return a;
}
/** The opponent's move: two moves deep plus the captures that follow, a little uneven so no two games are the same. */
export function pickMove(s: ChessState, rand: () => number = Math.random, depth = 2): Move | null {
  let best: Move | null = null, top = -Infinity;
  for (const m of order(s, movesFor(s))) {
    const v = -look(play(s, m), depth - 1, -Infinity, -top + 30, 3) + rand() * 24;
    if (v > top) { top = v; best = m; }
  }
  return best;
}
