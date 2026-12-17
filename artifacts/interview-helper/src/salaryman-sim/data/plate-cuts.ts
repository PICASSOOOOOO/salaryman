/**
 * Floors 5% smaller (user, Dec 17: "the floor is too big", "all floors"): 229 x 229 became 218 x 218 by taking out
 * eleven whole columns and eleven whole rows from inside suites and halls, never on a wall line. The plan is still
 * drawn in the old 229 coordinates and every absolute coordinate passes through X() or Y(), so walls, doors and
 * corridors keep their exact widths and the building stays mirror-symmetric. No imports, so anything can use it.
 */
export const OLD_SIZE = 229;
// west outer suites (3), west inner suites (2), the elevator aisle (1), and the east side mirrored
/** The second 5% cut is ready but off until every hard-placed coordinate is moved onto it. */
const SECOND_CUT = true;
const CUT_X1 = [5, 12, 25, 60, 70, 114, 158, 168, 203, 216, 223] as const;
// second pass (user, Dec 17: "reduce the floors size all floors by 5%" again): twelve more columns, in mirror pairs,
// all inside rooms on every floor. The same numbers on the 218 plate (for moving saves) are CUT2_X218.
const CUT_X2 = [31, 40, 50, 61, 66, 79, 149, 162, 167, 178, 188, 197] as const;
const CUT2_X218 = [28, 37, 47, 57, 62, 74, 143, 155, 160, 170, 180, 189] as const;
export const CUT_X = [...CUT_X1, ...(SECOND_CUT ? CUT_X2 : [])].sort((a, b) => a - b);
// back rooms, the first suite row, one in each of the other suite rows, and two in the south row
const CUT_Y1 = [10, 30, 57, 79, 101, 128, 149, 170, 190, 214, 218] as const;
const CUT_Y2 = [5, 15, 28, 42, 63, 85, 108, 135, 156, 177, 205, 220] as const;
const CUT2_Y218 = [5, 14, 27, 40, 60, 81, 103, 129, 149, 169, 196, 209] as const;
export const CUT_Y = [...CUT_Y1, ...(SECOND_CUT ? CUT_Y2 : [])].sort((a, b) => a - b);
export const SIZE = OLD_SIZE - CUT_X.length; // 218 now, 206 once SECOND_CUT is on
const shift = (cuts: readonly number[], v: number) => { let n = 0; for (const c of cuts) if (c < v) n++; return v - n; };
/** An old x (0-228) on the new plate (0-217). */
export const X = (v: number) => shift(CUT_X, v);
/** An old y (0-228) on the new plate (0-217). */
export const Y = (v: number) => shift(CUT_Y, v);
/** A position on the 218 plate, on today's plate (tests and anything written for 218 use these). */
export const X218 = (v: number) => (SECOND_CUT ? shift(CUT2_X218, v) : v);
export const Y218 = (v: number) => (SECOND_CUT ? shift(CUT2_Y218, v) : v);
/** Positions saved before the cut (beds, built pieces, places) are moved with this, once (PLATE_MARK). */
export const PLATE_MARK = "salaryman.sim.plate";
export const PLATE_VERSION = SECOND_CUT ? "206" : "218";

/**
 * Moves everything this device saved in old coordinates onto the new plate, once: your bed, the pieces built in your
 * suite, saved places, kept floor items and the live view. Runs before the save is read.
 */
export function migratePlate(): void {
  try {
    const mark = localStorage.getItem(PLATE_MARK);
    if (mark === PLATE_VERSION) return;
    // saves made on the 218 plate move by the second cut only; older ones (229) by both
    const from218 = SECOND_CUT && mark === "218";
    const X2 = (v: number) => shift(CUT2_X218, v), Y2 = (v: number) => shift(CUT2_Y218, v);
    const mx = from218 ? X2 : X, my = from218 ? Y2 : Y;
    const xy = <T extends { x?: unknown; y?: unknown }>(o: T): T => (typeof o?.x === "number" && typeof o?.y === "number" ? { ...o, x: mx(o.x as number), y: my(o.y as number) } : o);
    const edit = (key: string, f: (v: unknown) => unknown, store: Storage = localStorage) => {
      const raw = store.getItem(key);
      if (!raw) return;
      try { store.setItem(key, JSON.stringify(f(JSON.parse(raw)))); } catch { /* leave it */ }
    };
    edit("salaryman.sim.save", (v) => {
      const s = v as { bed?: { x: number; y: number } | null; built?: Array<{ x: number; y: number }> };
      return { ...s, ...(s.bed ? { bed: xy(s.bed) } : {}), ...(Array.isArray(s.built) ? { built: s.built.map(xy) } : {}) };
    });
    edit("salaryman.places", (v) => (Array.isArray(v) ? v.map(xy) : v));
    edit("salaryman.sim.items", (v) => (v && typeof v === "object" ? Object.fromEntries(Object.entries(v as Record<string, unknown[]>).map(([k, list]) => [k, Array.isArray(list) ? list.map((o) => xy(o as { x: number; y: number })) : list])) : v));
    try { edit("salaryman.liveView", (v) => xy(v as { x: number; y: number }), sessionStorage); } catch { /* no session storage */ }
    localStorage.setItem(PLATE_MARK, PLATE_VERSION);
  } catch { /* private mode: nothing saved to move */ }
}
