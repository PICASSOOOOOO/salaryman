/**
 * SALARYMAN: the tower's six passenger elevators, dispatched live per city (user, Dec 19: "the elevator scenes have to
 * be live with whoever activated the elevator, just like a real elevator system"). A car goes where it is called. Each
 * car is a list of planned stops (floor, arrive, depart) with who gets on and off at each; a call boards the caller at
 * the car's next stop on their floor if there is one, or adds one, and lets them off at a stop on their floor after
 * that (or adds one at the end). So people ride together, a car stops on the way for other people's calls, and every
 * player in the city sees the same cars. Kept in memory, like presence; a stop is forgotten a minute after it departs.
 */
export const CARS = ["E1", "E2", "E3", "E4", "E5", "E6"] as const;
export type Car = (typeof CARS)[number];
export const DWELL_MS = 4000;   // doors open at a stop
export const TRAVEL_MS = 2500;  // between neighbouring floors
export type Rider = { id: string; name: string; look?: "boy" | "girl" };
export type Stop = { floor: string; arrive: number; depart: number; on: Rider[]; off: Rider[] };
type CarPlan = { stops: Stop[]; rest: string; restSince: number };
const fl = (f: string) => Number.parseInt(f, 10) || 1;
const travel = (a: string, b: string) => Math.abs(fl(a) - fl(b)) * TRAVEL_MS;

const CITIES = new Map<string, Record<Car, CarPlan>>();
function plansFor(city: string): Record<Car, CarPlan> {
  let p = CITIES.get(city);
  if (!p) {
    // the cars start the day spread over the floors, idle with their doors shut
    p = Object.fromEntries(CARS.map((c, i) => [c, { stops: [], rest: ["01", "02", "03", "01", "04", "02"][i], restSince: 0 }])) as Record<Car, CarPlan>;
    CITIES.set(city, p);
  }
  return p;
}
function prune(p: CarPlan, now: number) {
  while (p.stops.length && p.stops[0].depart < now - 60_000) {
    const s = p.stops.shift()!;
    if (!p.stops.length) { p.rest = s.floor; p.restSince = s.depart; }
  }
}
/** Where the car is free from, after its last planned stop. */
const freeFrom = (p: CarPlan, now: number) => {
  const last = p.stops[p.stops.length - 1];
  return last && last.depart > now ? { floor: last.floor, at: last.depart } : { floor: last?.floor ?? p.rest, at: now };
};

export type CallResult = { car: Car; board: number; arrive: number };
/**
 * Call a car from `from` to `to`. Picks the car that gets the caller there soonest, joining a stop it already makes
 * at the caller's floor (still at least a second and a half before it leaves) when that is quicker.
 */
export function callCar(city: string, from: string, to: string, who: Rider, now = Date.now()): CallResult {
  const plans = plansFor(city);
  // a car already stopping at your floor wins a near tie (a few seconds), so people on the same floor share a car
  const SHARE_MS = 5000;
  let best: { car: Car; board: number; arrive: number; score: number; apply: () => void } | null = null;
  for (const car of CARS) {
    const p = plans[car];
    prune(p, now);
    // already planning to stop here? board there, then get off at a later stop on `to`, or add one at the end
    const k = p.stops.findIndex((s) => s.floor === from && s.depart > now + 1500);
    if (k >= 0) {
      const after = p.stops.slice(k + 1).findIndex((s) => s.floor === to);
      const end = freeFrom(p, now);
      const arrive = after >= 0 ? p.stops[k + 1 + after].arrive : end.at + travel(end.floor, to);
      const board = Math.max(now, p.stops[k].arrive);
      const cand = { car, board, arrive, score: arrive - SHARE_MS, apply: () => {
        p.stops[k].on.push(who);
        if (after >= 0) p.stops[k + 1 + after].off.push(who);
        else p.stops.push({ floor: to, arrive, depart: arrive + DWELL_MS, on: [], off: [who] });
      } };
      if (!best || cand.score < best.score) best = cand;
      continue;
    }
    const f = freeFrom(p, now);
    const reach = f.at + travel(f.floor, from);
    const leave = reach + DWELL_MS;
    const arrive = leave + travel(from, to);
    const cand = { car, board: reach, arrive, score: arrive, apply: () => {
      p.stops.push({ floor: from, arrive: reach, depart: leave, on: [who], off: [] });
      p.stops.push({ floor: to, arrive, depart: arrive + DWELL_MS, on: [], off: [who] });
    } };
    if (!best || cand.score < best.score) best = cand;
  }
  best!.apply();
  return { car: best!.car, board: best!.board, arrive: best!.arrive };
}
/** Drop a caller who walked away before the car came (the car still stops, empty). */
export function cancelCall(city: string, car: Car, riderId: string) {
  const p = plansFor(city)[car];
  for (const s of p.stops) { s.on = s.on.filter((r) => r.id !== riderId); s.off = s.off.filter((r) => r.id !== riderId); }
}
/** Every car's plan for the city, for the clients to draw (rider ids are the opaque presence ids). */
export function carsView(city: string, now = Date.now()) {
  const plans = plansFor(city);
  return Object.fromEntries(CARS.map((c) => { prune(plans[c], now); return [c, { rest: plans[c].rest, restSince: plans[c].restSince, stops: plans[c].stops }]; }));
}
