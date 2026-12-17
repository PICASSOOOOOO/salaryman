/**
 * Trash (user, Dec 16, Star Citizen in mind): anything can be dropped, and people in the tower drop litter. Litter
 * lies on the floor until someone picks it up; a bin takes whatever you hold. Cleaning is a job: every piece of TRASH
 * put in a bin pays ƒ2 (Pablo Corp's cleaning budget) and a little XP. Dropped items keep their name, so you (or
 * anyone) can pick them back up.
 */
export const TRASH_ITEM = "TRASH";
export const CLEANUP_FIAT = 2;
export const CLEANUP_XP = 5;
/** Litter on a floor never piles past this many pieces; a new piece turns up every few minutes. */
export const LITTER_CAP = 14;
export const LITTER_EVERY_MS = 3 * 60_000;
export const litterId = (item: string) => `litter-${Date.now().toString(36)}${Math.floor(Math.random() * 1e4)}-${encodeURIComponent(item)}`;
export const litterItem = (propId: string): string | null => {
  const m = /^litter-[^-]+-(.+)$/.exec(propId);
  return m ? decodeURIComponent(m[1]) : null;
};

// The B1 trash crew (user, Dec 17: "the basement business need to begin so they can come and pick up the trash"):
// once a floor has a few pieces lying around, one of the crew on shift rides the service elevator up, walks the
// litter, bins it and goes back down.
export const SWEEP_AT = 3;          // pieces on the floor before the crew comes up
export const SWEEP_ROUTE = 8;       // pieces one trip collects
export const SWEEP_CHECK_MS = 60_000;
/** A short route through the litter: nearest piece first, then nearest to that, and so on. */
export function sweepRoute(from: { x: number; y: number }, pieces: Array<{ x: number; y: number }>, max = SWEEP_ROUTE) {
  const left = pieces.slice(); const out: Array<{ x: number; y: number }> = []; let at = from;
  while (left.length && out.length < max) {
    let bi = 0, bd = Infinity;
    left.forEach((p, i) => { const d = Math.abs(p.x - at.x) + Math.abs(p.y - at.y); if (d < bd) { bd = d; bi = i; } });
    at = left.splice(bi, 1)[0]; out.push(at);
  }
  return out;
}
