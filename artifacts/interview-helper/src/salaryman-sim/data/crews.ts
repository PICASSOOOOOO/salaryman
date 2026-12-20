/**
 * Basement crews at work (user, Dec 20: "design the basement floors and those systems for these crews to come from"):
 * each crew job has a home department in the basements. When a floor piles up broken things nobody has fixed,
 * one of that department's people on shift rides the service elevator up, walks the worst of it, fixes it and
 * goes back down. Players still get first go: the crew only comes once CREW_AT are waiting, and fixes CREW_TRIP a trip.
 */
export type CrewJob = { key: string; unit: string; broken: string; fixed: string; line: string };
export const CREW_JOBS: CrewJob[] = [
  { key: "fuse", unit: "B5-power-station", broken: "fusebox-blown", fixed: "fusebox-ok", line: "B5 POWER" },
  { key: "pipe", unit: "B6-plumbing-department", broken: "pipe-leak", fixed: "pipe-fixed", line: "B6 PLUMBING" },
  { key: "air", unit: "B6-water-pumping", broken: "airfilter-clogged", fixed: "airfilter-ok", line: "B6 WATER & AIR" },
];
export const CREW_AT = 3;
export const CREW_TRIP = 3;
export const CREW_CHECK_MS = 90_000;
export const crewSig = (key: string) => `crew:${key}`;
/** Who of the department is sent this hour (the same person for every player). */
export const crewOnShift = <T>(people: readonly T[], hour: number): T | null => (people.length ? people[hour % people.length] : null);

/** B3 Disaster Response (Dec 20): while a disaster holds a floor, responders come out to it and work the floor. */
export const DISASTER_UNIT = "B3-disaster-response";
export const DISASTER_CREW = 3;
export const DISASTER_SIG = "crew:disaster";

/** B4 Vital Supplies (Dec 20): medicine, water and food run up to the clinic, the pharmacy and the food counters, every 20 minutes. */
export const SUPPLY_UNIT = "B4-vital-supplies-storage";
export const SUPPLY_SIG = "courier:b4";
export const SUPPLY_EVERY_MIN = 20;
export const isVitalShop = (name: string) => /clinic|pharmacy|restaurant|cafe|common table/i.test(name);

/** B2 Corporate Security (Dec 20): two guards walk every upper floor that has no security of its own. */
export const PATROL_UNIT = "B2-corporate-security";
export const PATROL_SIG = "patrol:b2";
export const PATROL_GUARDS = 2;
export const patrolFloor = (floorId: string) => /^\d+$/.test(floorId) && floorId !== "01";
