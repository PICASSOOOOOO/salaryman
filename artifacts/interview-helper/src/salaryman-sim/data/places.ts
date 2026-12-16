/**
 * The address book (user, Dec 16): mark any spot to remember it, by name, and walk back to it later with a waypoint.
 * Saved on this device.
 */
export type Place = { id: string; name: string; floorId: string; x: number; y: number };
export const PLACES_KEY = "salaryman.places";
export function loadPlaces(): Place[] {
  try { const p = JSON.parse(localStorage.getItem(PLACES_KEY) ?? "[]") as Place[]; return Array.isArray(p) ? p : []; } catch { return []; }
}
export function savePlaces(p: Place[]) { try { localStorage.setItem(PLACES_KEY, JSON.stringify(p.slice(0, 60))); } catch { /* storage full */ } }
