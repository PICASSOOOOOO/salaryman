/**
 * Toru Utsumi: the building's easter egg. A salaryman who quit his corporate job long ago and just dances.
 * Pablo likes him so much he lets him in, and gave him a small apartment. Treat him as decoration: no job,
 * no wage, he lives on tips. He dances in the lobby and in the Pablo Corp offices, and rarely visits
 * someone's office as a guest. Players can dance with him: he copies whatever dance the player is doing.
 */
export const TORU = { id: "lobby-toru", displayName: "Toru Utsumi", homeFloorId: "52", apartmentRentPerDay: 0 } as const;

/** Working names, for the user to rename. `id` is what the animation code keys on. */
export const DANCES = [
  { id: "shuffle", name: "The Shuffle", beat: 2.2 },
  { id: "sway", name: "The Sway", beat: 1.1 },
  { id: "twist", name: "The Twist", beat: 3.0 },
] as const;
export type DanceId = (typeof DANCES)[number]["id"];
export const DANCE_SECONDS = 14;

/** His current signature dance: rotates through the list on the clock. */
export function toruDance(nowMs: number): DanceId {
  return DANCES[Math.floor(nowMs / 1000 / DANCE_SECONDS) % DANCES.length].id;
}

export type ToruPlace = "apartment" | "pablo-corp" | "lobby" | "guest";
/** Where he is by local hour. Guest visits are rare: about one evening in eight. */
export function whereToru(hour: number, dayOfYear = 0): ToruPlace {
  if (hour < 9) return "apartment";
  if (hour < 12 || (hour >= 16 && hour < 18)) return "pablo-corp";
  if (hour >= 18 && hour < 22 && (dayOfYear * 7 + hour) % 8 === 0) return "guest";
  if (hour < 22) return "lobby";
  return "apartment";
}

export const TIP_FIAT = 20;
