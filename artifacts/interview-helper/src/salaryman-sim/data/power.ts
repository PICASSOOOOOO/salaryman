/**
 * Shadow Tower's power. The city grid feeds the tower; when it drops, the backup generators in B1 (Power department)
 * carry the building on diesel. Disasters strike floors now and then (fire, flood, blackout) and Disaster Response in
 * B3 clears them. Everything is worked out from the real clock, so every player sees the same tower.
 *
 * What the player feels: an out floor goes dark (emergency lights only), its elevators stop (take the stairs),
 * and the crews are on the radio.
 */
export type Disaster = { kind: "BLACKOUT" | "FIRE" | "FLOOD"; floorId: string; startedAt: number; until: number };
export type PowerState = {
  gridUp: boolean;
  /** Backup generators running (only when the grid is down). */
  backupOn: boolean;
  /** Diesel left, 0..1. */
  fuel: number;
  /** Total load in kW and what the tower can supply right now. */
  demandKw: number;
  supplyKw: number;
  disaster: Disaster | null;
};

const HOUR = 3600e3;
export const GRID_KW = 4000;
export const BACKUP_KW = 1800;
/** Load per open floor (lights, elevators, machines, shops). */
export const FLOOR_KW = 260;

function rand(seed: number): number {
  let x = Math.imul(seed ^ 0x9e3779b9, 0x85ebca6b);
  x ^= x >>> 13; x = Math.imul(x, 0xc2b2ae35); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

/**
 * The tower's power at `now`. Each real hour has a small chance of a grid drop (about 1 in 30) and of a disaster on
 * one floor (about 1 in 25). A disaster lasts 20 to 45 minutes until the crews clear it.
 */
export function powerAt(now: number, openFloors: readonly string[]): PowerState {
  const hour = Math.floor(now / HOUR);
  const inHour = (now % HOUR) / HOUR;
  const gridDrop = rand(hour * 7 + 1) < 1 / 30;
  // a grid drop starts at a random minute and lasts up to 25 minutes
  const dropStart = rand(hour * 7 + 2) * 0.6, dropLen = 0.15 + rand(hour * 7 + 3) * 0.27;
  const gridUp = !(gridDrop && inHour >= dropStart && inHour < dropStart + dropLen);
  const demandKw = openFloors.length * FLOOR_KW;
  // diesel: tops up every day at 6 AM, burns while the generators run
  const fuel = gridUp ? 1 : Math.max(0, 1 - (inHour - dropStart) * 0.8);
  const backupOn = !gridUp && fuel > 0;
  const supplyKw = gridUp ? GRID_KW : backupOn ? BACKUP_KW : 0;

  let disaster: Disaster | null = null;
  for (const h of [hour, hour - 1]) {
    if (rand(h * 11 + 5) >= 1 / 25 || !openFloors.length) continue;
    const kinds: Disaster["kind"][] = ["BLACKOUT", "FIRE", "FLOOD"];
    const kind = kinds[Math.floor(rand(h * 11 + 6) * kinds.length)];
    const floorId = openFloors[Math.floor(rand(h * 11 + 7) * openFloors.length)];
    const startedAt = h * HOUR + Math.floor(rand(h * 11 + 8) * HOUR);
    const until = startedAt + (20 + Math.floor(rand(h * 11 + 9) * 25)) * 60e3;
    if (now >= startedAt && now < until) disaster = { kind, floorId, startedAt, until };
  }
  return { gridUp, backupOn, fuel, demandKw, supplyKw, disaster };
}

/** Is this floor without power? The whole tower when supply falls short of the load, or the one floor a disaster hit. */
export function floorDark(p: PowerState, floorId: string): boolean {
  if (p.supplyKw < p.demandKw * (p.backupOn ? 0.5 : 1)) return true;
  return p.disaster?.floorId === floorId && p.disaster.kind !== "FLOOD";
}

/** Can the elevators run to or from this floor? Generators keep one car going; a dark or flooded floor has none. */
export const elevatorsRun = (p: PowerState, floorId: string) => !floorDark(p, floorId) && !(p.disaster?.floorId === floorId && p.disaster.kind === "FLOOD");

export function powerLine(p: PowerState): string | null {
  if (p.disaster) return `${p.disaster.kind} ON ${p.disaster.floorId} · DISASTER RESPONSE ON THE WAY`;
  if (!p.gridUp && p.backupOn) return "CITY GRID DOWN · BACKUP GENERATORS RUNNING";
  if (!p.gridUp) return "BLACKOUT · GENERATORS OUT OF FUEL";
  return null;
}
