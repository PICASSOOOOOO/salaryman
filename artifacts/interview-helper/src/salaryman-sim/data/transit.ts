/**
 * The lifts and the stairwell: how the player moves between floors.
 * Everything is a pure function of the clock, so the cars are in the same place for everyone,
 * stay in sync with what the panel says, and can be tested.
 *
 * Four passenger lifts (E1 to E4) sweep the open floors up and down, stopping at every floor with
 * the doors open for a while. You call the one that arrives first. The service lift is staff-only.
 * The stairs cost a quarter heart per flight and take longer, but they are always there.
 */
import { OPEN_TOWER_FLOOR_IDS } from "./tower-floors";

export type CarId = "E1" | "E2" | "E3" | "E4";
export const CARS: readonly CarId[] = ["E1", "E2", "E3", "E4"];

/** Floors the passenger lifts serve today (lobby first). Basements open later through the service lift. */
export const SERVED_FLOORS: readonly string[] = ["01", ...OPEN_TOWER_FLOOR_IDS];

export const DWELL_S = 4;       // doors open at a stop
export const TRAVEL_S = 1.0;    // between neighbouring floors
const SWEEP_STEPS = (SERVED_FLOORS.length - 1) * 2; // up and back down
const STOP_S = DWELL_S + TRAVEL_S;
const CYCLE_S = SWEEP_STEPS * STOP_S;

/** Position in the sweep of a car, in seconds, with the cars spread evenly around the cycle. */
function phase(car: CarId, nowMs: number): number {
  const offset = (CARS.indexOf(car) * CYCLE_S) / CARS.length;
  return (((nowMs / 1000 + offset) % CYCLE_S) + CYCLE_S) % CYCLE_S;
}

/** Index into SERVED_FLOORS for step k of the sweep (0..SWEEP_STEPS-1). */
function floorOfStep(step: number): number {
  const top = SERVED_FLOORS.length - 1;
  return step <= top ? step : SWEEP_STEPS - step;
}

export type CarState = { car: CarId; floorId: string; doorsOpen: boolean; direction: "up" | "down"; moving: boolean };

export function carAt(car: CarId, nowMs: number): CarState {
  const p = phase(car, nowMs);
  const step = Math.floor(p / STOP_S);
  const within = p - step * STOP_S;
  const top = SERVED_FLOORS.length - 1;
  const here = floorOfStep(step);
  const direction = step < top ? "up" : "down";
  if (within < DWELL_S) return { car, floorId: SERVED_FLOORS[here], doorsOpen: true, direction, moving: false };
  // between this stop and the next: report the floor it is leaving
  return { car, floorId: SERVED_FLOORS[here], doorsOpen: false, direction, moving: true };
}

/** Seconds until the car stands at `floorId` with its doors open (0 when they are open there now). */
export function etaSeconds(car: CarId, floorId: string, nowMs: number): number {
  const target = SERVED_FLOORS.indexOf(floorId);
  if (target < 0) return Infinity;
  const p = phase(car, nowMs);
  for (let k = 0; k <= SWEEP_STEPS; k++) {
    const stepAbs = Math.floor(p / STOP_S) + k;
    const step = stepAbs % SWEEP_STEPS;
    if (floorOfStep(step) !== target) continue;
    const start = stepAbs * STOP_S;
    const end = start + DWELL_S;
    if (p >= start && p < end) return 0;
    if (start > p) return start - p;
  }
  return Infinity;
}

/** The car that reaches this floor soonest. */
export function nextCar(floorId: string, nowMs: number): { car: CarId; wait: number } {
  let best = { car: CARS[0], wait: Infinity };
  for (const car of CARS) {
    const wait = etaSeconds(car, floorId, nowMs);
    if (wait < best.wait) best = { car, wait };
  }
  return best;
}

const index = (floorId: string) => SERVED_FLOORS.indexOf(floorId);
export const flightsBetween = (a: string, b: string) => Math.abs(index(a) - index(b));

/** Riding time once you are in the car. */
export function rideSeconds(from: string, to: string): number {
  return Math.round((1.5 + flightsBetween(from, to) * 0.9) * 10) / 10;
}

export const STAIRS_MAX_FLIGHTS = 4;
export const STAIRS_QUARTERS_PER_FLIGHT = 1; // stamina is counted in quarter hearts
export const STAIRS_SECONDS_PER_FLIGHT = 3.5;

export type StairsPlan = { ok: true; flights: number; quarters: number; seconds: number } | { ok: false; reason: string };

export function stairsPlan(from: string, to: string, staminaQuarters: number): StairsPlan {
  if (index(to) < 0 || index(from) < 0) return { ok: false, reason: "NOT OPEN" };
  const flights = flightsBetween(from, to);
  if (flights === 0) return { ok: false, reason: "YOU ARE HERE" };
  if (flights > STAIRS_MAX_FLIGHTS) return { ok: false, reason: "TAKE THE LIFT" };
  const quarters = flights * STAIRS_QUARTERS_PER_FLIGHT;
  if (staminaQuarters < quarters) return { ok: false, reason: "TOO TIRED" };
  return { ok: true, flights, quarters, seconds: Math.round(flights * STAIRS_SECONDS_PER_FLIGHT * 10) / 10 };
}

/** Service lift: staff only. It reaches the basements, which are not open to play yet. */
export const SERVICE_FLOORS: readonly string[] = ["B6", "B5", "B4", "B3", "B2", "B1", "01"];
export const mayRideService = (keys: ReadonlySet<string> | readonly string[] | undefined) =>
  Boolean(keys && (keys instanceof Set ? keys.has("staff") : (keys as readonly string[]).includes("staff")));

/** Where you step out: in front of the lift doors or the stairwell, the same spot on every floor. */
export const HALL_TOP_ROW = 113;
export const ARRIVAL = {
  lift: { x: 4, y: HALL_TOP_ROW + 6 },
  stairs: { x: 3, y: HALL_TOP_ROW + 3 },
} as const;
