/**
 * Eight-ball for the pool table: the balls, the cushions, the pockets, the rules, and an opponent who lines up real shots.
 * The table is 200 x 100 units. Ball 0 is the cue ball, 8 is the eight, 1-7 are solids, 9-15 stripes.
 */
export const TW = 200, TH = 100, R = 3.1, POCKET = 6.4, MAX_SPEED = 470;
export type Ball = { n: number; x: number; y: number; vx: number; vy: number; down: boolean };
export type Side = 0 | 1;
export type Group = "solids" | "stripes";
export type PoolState = { balls: Ball[]; turn: Side; /** what the player (side 0) is shooting at; the opponent has the other */ mine: Group | null; winner: Side | null; note: string };
export const POCKETS = [[0, 0], [TW / 2, -1.5], [TW, 0], [0, TH], [TW / 2, TH + 1.5], [TW, TH]] as const;
export const HEAD = { x: 50, y: TH / 2 };

export function rackUp(): PoolState {
  const balls: Ball[] = [{ n: 0, ...HEAD, vx: 0, vy: 0, down: false }], racked = [1, 9, 2, 10, 8, 3, 11, 4, 12, 5, 13, 6, 14, 7, 15];
  let i = 0;
  for (let row = 0; row < 5; row++) for (let k = 0; k <= row; k++) balls.push({ n: racked[i++], x: 146 + row * (R * 1.76), y: TH / 2 + (k - row / 2) * (R * 2.03), vx: 0, vy: 0, down: false });
  return { balls, turn: 0, mine: null, winner: null, note: "YOUR BREAK" };
}
export const groupOf = (n: number): Group | null => (n === 0 || n === 8 ? null : n < 8 ? "solids" : "stripes");
export const groupFor = (s: PoolState, side: Side): Group | null => (!s.mine ? null : (side === 0) === (s.mine === "solids") ? "solids" : "stripes");
export const leftFor = (s: PoolState, side: Side) => { const g = groupFor(s, side); return g ? s.balls.filter((b) => !b.down && groupOf(b.n) === g).length : 7; };
export const moving = (bs: Ball[]) => bs.some((b) => !b.down && (b.vx !== 0 || b.vy !== 0));

export type Shot = { sunk: number[]; first: number | null };
export const newShot = (): Shot => ({ sunk: [], first: null });
export function strike(bs: Ball[], angle: number, power: number) {
  const c = bs[0], v = Math.max(0, Math.min(1, power)) * MAX_SPEED;
  c.vx = Math.cos(angle) * v; c.vy = Math.sin(angle) * v;
}
/** One small step of time (keep it at 1/240 s or less). Returns how hard the hardest click was, for the sound. */
export function step(bs: Ball[], shot: Shot, dt: number): number {
  let click = 0;
  for (const b of bs) {
    if (b.down || (!b.vx && !b.vy)) continue;
    b.x += b.vx * dt; b.y += b.vy * dt;
    const v = Math.hypot(b.vx, b.vy), slow = Math.max(0, v - (20 + v * 0.34) * dt), f = v < 1.2 ? 0 : slow / v;
    b.vx *= f; b.vy *= f;
    if (POCKETS.some(([px, py]) => Math.hypot(b.x - px, b.y - py) < POCKET)) { b.down = true; b.vx = b.vy = 0; shot.sunk.push(b.n); continue; }
    // the cushions stop short of the pocket mouths, so a ball near one rolls in instead of bouncing off thin air
    const mouth = POCKETS.some(([px, py]) => Math.hypot(b.x - px, b.y - py) < POCKET + 2);
    if (!mouth) {
      if (b.x < R && b.vx < 0) { b.x = R; b.vx *= -0.8; } else if (b.x > TW - R && b.vx > 0) { b.x = TW - R; b.vx *= -0.8; }
      if (b.y < R && b.vy < 0) { b.y = R; b.vy *= -0.8; } else if (b.y > TH - R && b.vy > 0) { b.y = TH - R; b.vy *= -0.8; }
    } else { b.x = Math.max(-4, Math.min(TW + 4, b.x)); b.y = Math.max(-4, Math.min(TH + 4, b.y)); }
  }
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
    const a = bs[i], b = bs[j]; if (a.down || b.down) continue;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d >= R * 2 || d === 0) continue;
    const nx = dx / d, ny = dy / d, lap = (R * 2 - d) / 2;
    a.x -= nx * lap; a.y -= ny * lap; b.x += nx * lap; b.y += ny * lap;
    const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (rel <= 0) continue;
    if (i === 0 && shot.first === null) shot.first = b.n;
    const p = rel * 0.97; a.vx -= p * nx; a.vy -= p * ny; b.vx += p * nx; b.vy += p * ny;
    click = Math.max(click, rel);
  }
  return click;
}

/** The balls have stopped: who shoots next, and did anyone win? */
export function settle(s: PoolState, shot: Shot): PoolState {
  const me = s.turn, them = (1 - me) as Side, balls = s.balls.map((b) => ({ ...b })), who = me === 0 ? "YOU" : "THE HOUSE";
  let mine = s.mine;
  const g = groupFor(s, me), scratch = shot.sunk.includes(0);
  const hadLeft = g ? s.balls.filter((b) => groupOf(b.n) === g && (!b.down || shot.sunk.includes(b.n))).length : 7;
  if (shot.sunk.includes(8)) {
    const won = hadLeft === 0 && !scratch && shot.first === 8;
    return { ...s, balls, winner: won ? me : them, note: won ? `${who} SANK THE EIGHT` : scratch ? "SCRATCHED ON THE EIGHT" : "THE EIGHT WENT DOWN TOO SOON" };
  }
  const wrong = shot.first === null || (g ? (hadLeft === 0 ? shot.first !== 8 : groupOf(shot.first) !== g) : shot.first === 8);
  const foul = scratch || wrong, own = shot.sunk.filter((n) => groupOf(n));
  if (!mine && !foul && own.length) { const got = groupOf(own[0])!; mine = me === 0 ? got : got === "solids" ? "stripes" : "solids"; }
  const mineNow = groupFor({ ...s, mine }, me), good = own.some((n) => !mineNow || groupOf(n) === mineNow);
  if (scratch) {
    // the cue ball comes back on the head spot, or the nearest clear place along that line
    const c = balls[0]; c.down = false; c.x = HEAD.x; c.y = HEAD.y; c.vx = c.vy = 0;
    for (let k = 0; k < 40 && balls.some((b) => b.n && !b.down && Math.hypot(b.x - c.x, b.y - c.y) < R * 2.05); k++) c.y = HEAD.y + (k % 2 ? 1 : -1) * Math.ceil((k + 1) / 2) * 2;
  }
  const again = good && !foul;
  const note = scratch ? "SCRATCH" : shot.first === null ? "HIT NOTHING" : wrong ? "WRONG BALL FIRST" : again ? (me === 0 ? "NICE. GO AGAIN" : "THE HOUSE GOES AGAIN") : "";
  return { balls, mine, turn: again ? me : them, winner: null, note };
}

const clear = (bs: Ball[], ax: number, ay: number, bx: number, by: number, skip: number[]) => {
  const len = Math.hypot(bx - ax, by - ay) || 1, ux = (bx - ax) / len, uy = (by - ay) / len;
  return bs.every((o) => { if (o.down || skip.includes(o.n)) return true; const t = (o.x - ax) * ux + (o.y - ay) * uy; return t < 0 || t > len || Math.abs((o.x - ax) * uy - (o.y - ay) * ux) > R * 1.95; });
};
/** What this side may hit now. */
export const targets = (s: PoolState, side: Side) => { const g = groupFor(s, side), own = s.balls.filter((b) => b.n && !b.down && b.n !== 8 && (!g || groupOf(b.n) === g)); return own.length ? own : s.balls.filter((b) => b.n === 8 && !b.down); };
/** The opponent's shot: the easiest open pot, with a human wobble; nothing open, it hits the nearest ball of its own. */
export function houseShot(s: PoolState, rand: () => number = Math.random): { angle: number; power: number } {
  const c = s.balls[0]; let best = { score: -1, angle: 0, power: 0.5 };
  for (const b of targets(s, s.turn)) for (const [px, py] of POCKETS) {
    const d = Math.hypot(px - b.x, py - b.y), gx = b.x - ((px - b.x) / d) * R * 2, gy = b.y - ((py - b.y) / d) * R * 2, reach = Math.hypot(gx - c.x, gy - c.y);
    const cut = ((gx - c.x) * (px - b.x) + (gy - c.y) * (py - b.y)) / (reach * d || 1);
    if (cut < 0.25 || !clear(s.balls, c.x, c.y, gx, gy, [0, b.n]) || !clear(s.balls, b.x, b.y, px, py, [0, b.n])) continue;
    const score = (cut * cut * 100) / (d * 0.6 + reach * 0.4 + 20);
    if (score > best.score) best = { score, angle: Math.atan2(gy - c.y, gx - c.x), power: Math.min(0.85, 0.28 + (reach + d / cut) / 520) };
  }
  if (best.score < 0) { const near = targets(s, s.turn).sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y))[0]; best = { score: 0, angle: near ? Math.atan2(near.y - c.y, near.x - c.x) : 0, power: 0.5 }; }
  return { angle: best.angle + (rand() + rand() - 1) * 0.03, power: best.power };
}
/** Where the cue ball would first touch something on this line, for the aiming guide. */
export function aimAt(bs: Ball[], angle: number): { x: number; y: number; hit: Ball | null } {
  const c = bs[0], ux = Math.cos(angle), uy = Math.sin(angle);
  let t = Math.min(ux > 0 ? (TW - R - c.x) / ux : ux < 0 ? (R - c.x) / ux : 1e9, uy > 0 ? (TH - R - c.y) / uy : uy < 0 ? (R - c.y) / uy : 1e9), hit: Ball | null = null;
  for (const b of bs) { if (!b.n || b.down) continue; const p = (b.x - c.x) * ux + (b.y - c.y) * uy, q = Math.abs((b.x - c.x) * uy - (b.y - c.y) * ux); if (p <= 0 || q >= R * 2) continue; const k = p - Math.sqrt(4 * R * R - q * q); if (k < t) { t = k; hit = b; } }
  t = Math.max(0, t);
  return { x: c.x + ux * t, y: c.y + uy * t, hit };
}
