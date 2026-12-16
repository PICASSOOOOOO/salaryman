/**
 * Shadow Tower radio: Pablo Corp ads and tower news, one line at a time.
 * Music for it will come from 1999 and HUMMINGBIRD. The station never shows when a post
 * will turn over; it only reports what has already happened.
 */
import { turnovers } from "./npc-jobs";
import { rentableSlots } from "./lease";
import { sameRoom } from "./rooms";

/**
 * The radio devices. Music only plays from a radio, and gets quieter with distance. Every floor above ground
 * has one on the west lounge table (same spot on the shared plate); basements have none.
 */
import { RADIO_SPOT, floorHasRadio } from "./radio-spot";
export { RADIO_SPOT, floorHasRadio };
/** The lobby radio (kept for older callers). */
export const RADIO_TILE = { floorId: "01", ...RADIO_SPOT } as const;
export const RADIO_RANGE = 70;

/** 0 to 1: how loud the floor's radio sounds to a listener. Silent past its range and on floors without one. */
export function radioLoudness(floorId: string, x: number, y: number): number {
  if (!floorHasRadio(floorId)) return 0;
  const d = Math.hypot(x - RADIO_SPOT.x, y - RADIO_SPOT.y);
  if (d >= RADIO_RANGE) return 0;
  const k = 1 - d / RADIO_RANGE;
  // like Metal Gear Solid: through a wall you still hear it, just quieter and muffled (see radioMuffle)
  return sameRoom({ x, y }, RADIO_SPOT) ? k * k : k * k * 0.35;
}

/** 0 in the radio's own room, 0.8 through a wall: how muffled it sounds. */
export const radioMuffle = (x: number, y: number) => (sameRoom({ x, y }, RADIO_SPOT) ? 0 : 0.8);

export type Broadcast = { kind: "ad" | "news"; line: string };

export const STATION = "SHADOW TOWER RADIO";
export const LINE_MS = 12000;

const ADS: string[] = [
  "Lumen Care Clinic, Mezzanine. We catch you when you fall. ƒ500, billed to your account.",
  "Third Shift Pharmacy never closes. Neither do you.",
  "Banco Ombra. Your credit is our favorite hobby.",
  "Common Table 67. One long table. Everyone eats.",
  "SHADOW SPACE, in the lobby. A suite of your own, rented or bought.",
  "Pablo Corp. We keep the lights on. And the elevators moving.",
  "Mender-9 Terminal Works. If it hums, we can fix it.",
];

/** News built from what is actually true in the tower right now. */
export function news(now: number): string[] {
  const out: string[] = [];
  const open = rentableSlots(null);
  if (open.length > 0) {
    const cheapest = Math.min(...open.map((s) => s.rentFiatPerDay));
    out.push(`Suites are open in the tower. Rent from ƒ${cheapest} a day. Ask SHADOW SPACE in the lobby.`);
  }
  if (turnovers("lobby-receptionist", now) > 0) out.push("There is a new face at the lobby reception desk.");
  if (turnovers("lobby-security-west", now) + turnovers("lobby-security-east", now) > 0) out.push("Pablo Corp security has changed shifts on the ground floor.");
  const hour = new Date(now).getHours();
  out.push(hour >= 22 || hour < 5 ? "It is the small hours. The clinic reminds you to drink water." : hour < 12 ? "Good morning, tower. The elevators are running." : "The tower is open. Walk, do not run.");
  return out;
}

/** What is on air at a moment in real time: ads and news take turns. */
export function broadcastAt(now: number): Broadcast {
  const slot = Math.floor(now / LINE_MS);
  const n = news(now);
  if (slot % 2 === 1 && n.length > 0) return { kind: "news", line: n[Math.floor(slot / 2) % n.length] };
  return { kind: "ad", line: ADS[Math.floor(slot / 2) % ADS.length] };
}
