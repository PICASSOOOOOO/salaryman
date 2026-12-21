/**
 * Item footprints for the SUITCASE (user, Dec 22, the "Probably Stolen" clip: "inventory grid should be like this; gfx
 * for guns, weapons, items should be rendered"). Every item takes a block of cells by its real shape (a pistol 3x2, a
 * bat 5x1, a can 1x1), like a survival-game case, and the case is a 10 x 6 board the items are packed into.
 */
import { stacksOf, type Stack } from "./item-kinds";

export const CASE_COLS = 10;
export const CASE_ROWS = 6;

export type Shape = { w: number; h: number; sprite: string };

const SHAPES: Array<[RegExp, Shape]> = [
  [/crate for/i, { w: 3, h: 3, sprite: "crate" }],
  [/trolley/i, { w: 2, h: 3, sprite: "crate" }],
  [/pistol|revolver|gun/i, { w: 3, h: 2, sprite: "pistol" }],
  [/\bbat\b/i, { w: 5, h: 1, sprite: "bat" }],
  [/crowbar/i, { w: 4, h: 1, sprite: "crowbar" }],
  [/\bpipe\b/i, { w: 4, h: 1, sprite: "pipe" }],
  [/knife|razor/i, { w: 3, h: 1, sprite: "knife" }],
  [/lockpick/i, { w: 2, h: 1, sprite: "lockpick" }],
  [/briefcase/i, { w: 3, h: 2, sprite: "briefcase" }],
  [/backpack/i, { w: 2, h: 3, sprite: "briefcase" }],
  [/purse/i, { w: 2, h: 2, sprite: "briefcase" }],
  [/helmet/i, { w: 2, h: 2, sprite: "helmet" }],
  [/radio|boombox|cd player/i, { w: 2, h: 2, sprite: "radio" }],
  [/flashlight/i, { w: 2, h: 1, sprite: "flashlight" }],
  [/fire kit/i, { w: 2, h: 1, sprite: "matches" }],
  [/^(150|golf cart|cargo truck)/i, { w: 1, h: 1, sprite: "keys" }],
  [/book|guide|manual|ledger|class/i, { w: 2, h: 2, sprite: "book" }],
  [/water|bottle|whiskey|amber 12|juice/i, { w: 1, h: 2, sprite: "bottle" }],
  [/cola|soda|lager|beer|can coffee|iced tea/i, { w: 1, h: 1, sprite: "can" }],
  [/ramen|noodle|broth|bowl|soup|dumpling|rice/i, { w: 1, h: 1, sprite: "cup" }],
  [/coffee|espresso|drip|tea|matcha|chamomile|jasmine/i, { w: 1, h: 1, sprite: "mug" }],
  [/cracker|croissant|pastry|snack|bar|fries|burger|hot dog|mackerel|fish/i, { w: 1, h: 1, sprite: "snack" }],
  [/electrolytes|tabs|steady|focus|iron skin|bandage|splint|detox|volta|halo dust|ironbloom|quiet/i, { w: 1, h: 1, sprite: "meds" }],
  [/gold|watch|coin|ring|necklace|jewel/i, { w: 1, h: 1, sprite: "gold" }],
  [/tape|\bcd\b/i, { w: 1, h: 1, sprite: "tape" }],
  [/earbuds|power bank|usb|phone|cable/i, { w: 1, h: 1, sprite: "gadget" }],
  [/trash|empty/i, { w: 1, h: 1, sprite: "trash" }],
];

export function shapeOf(name: string): Shape {
  for (const [re, s] of SHAPES) if (re.test(name)) return s;
  return { w: 1, h: 1, sprite: "" };
}

export type Placed = Stack & { x: number; y: number; w: number; h: number; sprite: string };

/** Packs the case's stacks onto the board, biggest first, top-left first fit. What doesn't fit comes back in `over`. */
/** Where the player put an item and whether it is turned, by item name. */
export type CasePin = { x: number; y: number; turn: boolean };
const PIN_KEY = "salaryman.sim.casePins";
export function loadPins(): Record<string, CasePin> {
  try { return JSON.parse(localStorage.getItem(PIN_KEY) ?? "{}") ?? {}; } catch { return {}; }
}
export function savePins(p: Record<string, CasePin>): void {
  try { localStorage.setItem(PIN_KEY, JSON.stringify(p)); } catch { /* ignore */ }
}

export function packCase(bag: readonly string[], cols = CASE_COLS, rows = CASE_ROWS, pins: Record<string, CasePin> = {}): { placed: Placed[]; over: Stack[]; used: number } {
  const stacks = stacksOf(bag);
  const order = stacks.map((s, i) => ({ s, i, sh: shapeOf(s.name) })).sort((a, b) => b.sh.w * b.sh.h - a.sh.w * a.sh.h || a.i - b.i);
  const grid = Array.from({ length: rows }, () => new Array<boolean>(cols).fill(false));
  const placed: Placed[] = [];
  const over: Stack[] = [];
  let used = 0;
  const fits = (x: number, y: number, w: number, h: number) => {
    if (x + w > cols || y + h > rows) return false;
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (grid[j][i]) return false;
    return true;
  };
  // Pinned items go first, where the player put them, if that spot is still free.
  const rest: typeof order = [];
  for (const o of order) {
    const pin = pins[o.s.name];
    const [w, h] = pin?.turn ? [o.sh.h, o.sh.w] : [o.sh.w, o.sh.h];
    if (pin && fits(pin.x, pin.y, w, h)) {
      for (let j = pin.y; j < pin.y + h; j++) for (let i = pin.x; i < pin.x + w; i++) grid[j][i] = true;
      used += w * h;
      placed.push({ ...o.s, x: pin.x, y: pin.y, w, h, sprite: o.sh.sprite });
    } else rest.push(o);
  }
  for (const { s, sh } of rest) {
    let spot: [number, number, number, number] | null = null;
    // Try as drawn, then turned on its side, so a long bat can stand up in a narrow gap.
    for (const [w, h] of sh.w === sh.h ? [[sh.w, sh.h]] : [[sh.w, sh.h], [sh.h, sh.w]]) {
      for (let y = 0; y < rows && !spot; y++) for (let x = 0; x < cols && !spot; x++) if (fits(x, y, w, h)) spot = [x, y, w, h];
      if (spot) break;
    }
    if (!spot) { over.push(s); continue; }
    const [x, y, w, h] = spot;
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) grid[j][i] = true;
    used += w * h;
    placed.push({ ...s, x, y, w, h, sprite: sh.sprite });
  }
  return { placed, over, used };
}


/**
 * What you can carry (user, Dec 22: "hands should be 1-3 items; body = pockets, maybe 7 more small items; the briefcase
 * gives you 25 extra and the suitcase 50 extra; all need to be bought; expensive"). Hands are three slots (POCKETS 1-2
 * and a third), the body's own pockets hold seven small (1x1) things, and containers you buy add boards: a BRIEFCASE
 * (or PURSE or BACKPACK) 5x5, a SUITCASE 10x5. The containers themselves are carried, not packed.
 */
export const HANDS = 3;
/** More room on every board (user, Dec 22: "hands and pockets can hold a decent weapon, add more squares for each and
 *  for all"): pockets 6x3 and take anything up to a pistol (3x2; a knife, a lockpick, a flashlight), never a bat, pipe
 *  or crowbar; a briefcase 7x5; a suitcase 12x6. */
export type Board = { id: "pockets" | "briefcase" | "suitcase"; label: string; cols: number; rows: number; smallOnly?: boolean; maxSide?: number };
export const BOARDS: Record<Board["id"], Board> = {
  pockets: { id: "pockets", label: "POCKETS", cols: 6, rows: 3, maxSide: 3 },
  briefcase: { id: "briefcase", label: "BRIEFCASE", cols: 7, rows: 5 },
  suitcase: { id: "suitcase", label: "SUITCASE", cols: 12, rows: 6 },
};
/** Fits the board's size limit (pockets: nothing longer than 3, nothing bigger than 3x2). */
export const fitsBoard = (b: Board, w: number, h: number) => !(b.smallOnly && (w > 1 || h > 1)) && !(b.maxSide && (Math.max(w, h) > b.maxSide || w * h > 6));
export const isContainer = (name: string) => /^(BRIEFCASE|PURSE|BACKPACK|SUITCASE)$/.test(name);
export function boardsFor(carried: readonly (string | null)[]): Board[] {
  const has = (re: RegExp) => carried.some((x) => !!x && re.test(x));
  return [BOARDS.pockets, ...(has(/^(BRIEFCASE|PURSE|BACKPACK)$/) ? [BOARDS.briefcase] : []), ...(has(/^SUITCASE$/) ? [BOARDS.suitcase] : [])];
}
export type CarryPin = CasePin & { board: Board["id"] };
export type BoardPack = { board: Board; placed: Placed[] };

/** Packs what you carry into the boards you have: small things go to your pockets first, the rest into the briefcase,
 *  then the suitcase, biggest first. What fits nowhere is over (too much to carry). */
export function packCarry(bag: readonly string[], boards: readonly Board[], pins: Record<string, CarryPin> = {}): { boards: BoardPack[]; over: Stack[]; used: number; total: number } {
  const stacks = stacksOf(bag.filter((x) => !isContainer(x)));
  const order = stacks.map((s, i) => ({ s, i, sh: shapeOf(s.name) })).sort((a, b) => b.sh.w * b.sh.h - a.sh.w * a.sh.h || a.i - b.i);
  const grids = new Map(boards.map((b) => [b.id, Array.from({ length: b.rows }, () => new Array<boolean>(b.cols).fill(false))]));
  const out: BoardPack[] = boards.map((b) => ({ board: b, placed: [] }));
  const over: Stack[] = [];
  let used = 0;
  const fits = (b: Board, x: number, y: number, w: number, h: number) => {
    if (!fitsBoard(b, w, h)) return false;
    if (x < 0 || y < 0 || x + w > b.cols || y + h > b.rows) return false;
    const g = grids.get(b.id)!;
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (g[j][i]) return false;
    return true;
  };
  const put = (bi: number, s: Stack, x: number, y: number, w: number, h: number, sprite: string) => {
    const g = grids.get(boards[bi].id)!;
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) g[j][i] = true;
    used += w * h;
    out[bi].placed.push({ ...s, x, y, w, h, sprite });
  };
  const rest: typeof order = [];
  for (const o of order) {
    const pin = pins[o.s.name];
    const bi = pin ? boards.findIndex((b) => b.id === pin.board) : -1;
    const [w, h] = pin?.turn ? [o.sh.h, o.sh.w] : [o.sh.w, o.sh.h];
    if (pin && bi >= 0 && fits(boards[bi], pin.x, pin.y, w, h)) put(bi, o.s, pin.x, pin.y, w, h, o.sh.sprite);
    else rest.push(o);
  }
  // things that fit the pockets go there first (a pistol, a knife, a can), the rest into the bags
  for (const { s, sh } of rest) {
    const tryOrder = boards.map((_, i) => i);
    let done = false;
    for (const bi of tryOrder) {
      const b = boards[bi];
      for (const [w, h] of sh.w === sh.h ? [[sh.w, sh.h]] : [[sh.w, sh.h], [sh.h, sh.w]]) {
        for (let y = 0; y < b.rows && !done; y++) for (let x = 0; x < b.cols && !done; x++) if (fits(b, x, y, w, h)) { put(bi, s, x, y, w, h, sh.sprite); done = true; }
        if (done) break;
      }
      if (done) break;
    }
    if (!done) over.push(s);
  }
  return { boards: out, over, used, total: boards.reduce((a, b) => a + b.cols * b.rows, 0) };
}
