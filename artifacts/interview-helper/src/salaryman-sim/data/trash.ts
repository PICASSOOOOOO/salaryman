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
