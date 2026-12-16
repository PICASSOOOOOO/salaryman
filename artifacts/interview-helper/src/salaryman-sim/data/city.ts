/**
 * The city outside Shadow Tower is the player's own city (user, Dec 16: "depends on the time zone").
 * It starts from the device's time zone (Asia/Bangkok -> BANGKOK) and the player can correct it at the street doors.
 * Outside is locked down: the police order everyone to shelter in place, so the street doors stay shut.
 */
export const CITY_KEY = "salaryman.city";
export function cityFromZone(zone: string): string {
  const last = zone.split("/").pop() ?? "";
  return last.replace(/_/g, " ").toUpperCase() || "THE CITY";
}
/**
 * The game's own city for each time zone (by UTC offset, in hours). The user names them: UTC+7 is HUDA CITY.
 * Zones without a name yet fall back to the device's time-zone city.
 */
export const ZONE_CITIES: Record<string, string> = { "7": "HUDA CITY" };
export function cityForOffset(offsetHours: number): string | null { return ZONE_CITIES[String(offsetHours)] ?? null; }
export function cityName(): string {
  try { const own = localStorage.getItem(CITY_KEY); if (own && own.trim()) return own.trim().toUpperCase(); } catch { /* private mode */ }
  const named = cityForOffset(-new Date().getTimezoneOffset() / 60);
  if (named) return named;
  try { return cityFromZone(Intl.DateTimeFormat().resolvedOptions().timeZone ?? ""); } catch { return "THE CITY"; }
}
export const lockdownLines = (city: string) => [
  `${city} IS ON LOCKDOWN.`,
  "THE POLICE ORDER EVERYONE TO SHELTER IN PLACE. THE STREET DOORS STAY SHUT UNTIL THE ORDER LIFTS.",
  "EVERYTHING YOU NEED IS INSIDE: FOOD, BEDS, A CLINIC, WORK.",
];
