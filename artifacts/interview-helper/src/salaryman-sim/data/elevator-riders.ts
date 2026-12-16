/**
 * Who rides the elevator with you: people whose day actually takes them between the two floors right now.
 * Residents of either floor going home or out, crew whose shift starts or ends within half an hour,
 * and (on the service car) the B1 crews. Deterministic for a given minute, so it holds still during a ride.
 */
import { ROSTER, type RosterNpc } from "./roster";
import { isAsleep, isWorking, shiftOf } from "./lives";
import { HOUSEHOLDS } from "./households";

export type Rider = { id: string; name: string; doing: string };

const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
};
const START: Record<string, number> = { day: 8, evening: 16, night: 0 };
/** Minutes until the next shift start (0-1439) and since the last shift end, for a person. */
function shiftClock(n: RosterNpc, minuteOfDay: number) {
  const start = START[shiftOf(n)] * 60;
  const end = (start + 8 * 60) % 1440;
  return { untilStart: (start - minuteOfDay + 1440) % 1440, sinceEnd: (minuteOfDay - end + 1440) % 1440 };
}

export function ridersFor(from: string, to: string, now: Date, capacity = 12, service = false): Rider[] {
  const hour = now.getHours(), minuteOfDay = hour * 60 + now.getMinutes();
  const bucket = Math.floor(minuteOfDay / 3); // the same faces for a few minutes
  const floors = new Set([from, to]);
  const out: Rider[] = [];
  const add = (n: RosterNpc | { id: string; name: string }, doing: string, chance: number) => {
    if (out.length >= capacity - 1 || out.some((r) => r.id === n.id)) return;
    if (hash(`${n.id}:${bucket}:${from}${to}`) < chance) out.push({ id: n.id, name: n.name, doing });
  };
  if (service) {
    for (const n of ROSTER) if (n.unitId.startsWith("B1-") && isWorking(n, hour)) add(n, `${n.unitName.toUpperCase()} · ON THE RUN`, 0.35);
    return out;
  }
  for (const h of HOUSEHOLDS) {
    if (!floors.has(h.floorId)) continue;
    const going = to === h.floorId ? "GOING HOME" : "HEADING OUT";
    for (const a of h.adults) {
      if (isAsleep(a, hour)) continue;
      const c = shiftClock(a, minuteOfDay);
      if (c.untilStart <= 30) add(a, `${a.title.toUpperCase()} · SHIFT IN ${c.untilStart} MIN`, 0.8);
      else if (c.sinceEnd <= 30) add(a, `${a.title.toUpperCase()} · OFF SHIFT`, 0.8);
      else if (!isWorking(a, hour)) add(a, going, 0.12);
    }
    if (hour >= 7 && hour < 21) for (const k of h.children) add(k, `${k.age} · ${going}`, 0.06);
  }
  // anyone else in the tower whose shift is about to start or has just ended passes through the lobby
  if (floors.has("01")) {
    for (const n of ROSTER) {
      const c = shiftClock(n, minuteOfDay);
      if (c.untilStart <= 15 || c.sinceEnd <= 15) add(n, `${n.unitName.toUpperCase()} · ${c.untilStart <= 15 ? "STARTING" : "DONE"}`, 0.05);
    }
  }
  return out;
}
