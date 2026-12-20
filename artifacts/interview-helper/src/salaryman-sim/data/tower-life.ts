/**
 * Tower life: who is out and about on a floor right now, by the real clock.
 * Pure data (no rendering): the widget turns these plans into walking people.
 *
 * - Crew on shift work behind their counter (the counter person is already the shop keeper).
 * - Shift change (12 AM, 8 AM, 4 PM): for the first minutes of the hour the incoming crew step out
 *   of the elevators and walk to their shop; the outgoing crew walk from the shop to the elevators and leave.
 * - Tiredness grows through a shift; tired crew take a ten-minute sit-down once an hour.
 * - Off duty and awake: a few people pass through the lobby and rest on the lounge sofas.
 * - Every hour B1 Shipping and Food Supply carry the restock up the service elevator to the shops.
 */
import { patronsInLobby } from "./patrons";
import { ROSTER, counterPerson, staffOf, type RosterNpc } from "./roster";
import { isAsleep, isWorking, shiftOf } from "./lives";
import { CLOSED_UNITS } from "./tower-floors";
import { fateOf, type Fate } from "./jobless-fates";

/** How many patrons walk the lobby at once (the rest are counted in the books). */
export const PATRON_WALKERS = 36;
export const SHIFT_CHANGE_HOURS = [0, 8, 16] as const;
/** How long a shift change takes on the floor (minutes). */
export const CHANGE_MINUTES = 12;
/** Deliveries come up at the top of every hour (data/supply.ts restocks hourly). */
export const COURIER_MINUTES = 10;
export const BREAK_MINUTES = 10;
const MAX_CREW_PER_SHOP = 2;
const COURIER_UNITS = ["B1-shipping", "B1-food-supply"];

const hash = (s: string): number => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return (h >>> 0) / 4294967296;
};

const SHIFT_START: Record<string, number> = { day: 8, evening: 16, night: 0 };

/** 0 at the start of a shift, 1 at its end; 0 when off. */
export function tiredness(n: RosterNpc, hour: number, minute = 0, roster: readonly RosterNpc[] = ROSTER): number {
  if (!isWorking(n, hour, roster)) return 0;
  const into = (hour - SHIFT_START[shiftOf(n, roster)] + 24) % 24 + minute / 60;
  return Math.min(1, into / 8);
}
export const isTired = (n: RosterNpc, hour: number, minute = 0, roster: readonly RosterNpc[] = ROSTER) => tiredness(n, hour, minute, roster) >= 0.6;

/** Tired crew take one ten-minute break an hour, each at their own time. */
export function onBreak(n: RosterNpc, hour: number, minute: number, roster: readonly RosterNpc[] = ROSTER): boolean {
  if (!isTired(n, hour, minute, roster)) return false;
  const start = Math.floor(hash(`${n.id}:break:${hour}`) * (60 - BREAK_MINUTES));
  return minute >= start && minute < start + BREAK_MINUTES;
}

const isChangeWindow = (hour: number, minute: number) => (SHIFT_CHANGE_HOURS as readonly number[]).includes(hour) && minute < CHANGE_MINUTES;

/** The crew (not the counter person) working this unit now, at most two. */
export function crewOnShift(unitId: string, hour: number, roster: readonly RosterNpc[] = ROSTER): RosterNpc[] {
  const keeper = counterPerson(unitId, hour, roster);
  return staffOf(unitId, roster).filter((n) => n.id !== keeper?.id && isWorking(n, hour, roster)).slice(0, MAX_CREW_PER_SHOP);
}

/** During a shift change: who walks in from the elevators and who walks out to them. */
export function shiftChange(unitId: string, hour: number, minute: number, roster: readonly RosterNpc[] = ROSTER): { arriving: RosterNpc[]; leaving: RosterNpc[] } {
  if (!isChangeWindow(hour, minute)) return { arriving: [], leaving: [] };
  const prev = (hour + 23) % 24;
  const crew = staffOf(unitId, roster);
  // people come and go over the whole window, each at their own minute, not all at once
  const due = (n: RosterNpc) => minute >= changeMinute(n, hour);
  return {
    arriving: crew.filter((n) => isWorking(n, hour, roster) && !isWorking(n, prev, roster) && due(n)).slice(0, MAX_CREW_PER_SHOP),
    leaving: crew.filter((n) => isWorking(n, prev, roster) && !isWorking(n, hour, roster)).slice(0, MAX_CREW_PER_SHOP),
  };
}
/** The minute of a shift change when this person walks in or out. */
export const changeMinute = (n: RosterNpc, hour: number) => Math.floor(hash(`${n.id}:change:${hour}`) * (CHANGE_MINUTES - 2));

/** A few people who are awake and off work drift through the floor this hour. */
export function offDuty(hour: number, cap = 6, roster: readonly RosterNpc[] = ROSTER, exclude: ReadonlySet<string> = new Set()): RosterNpc[] {
  return roster
    .filter((n) => !exclude.has(n.unitId) && !isAsleep(n, hour, roster) && !isWorking(n, hour, roster))
    .map((n) => [hash(`${n.id}:out:${hour}`), n] as const)
    .sort((a, b) => a[0] - b[0])
    .slice(0, cap)
    .map(([, n]) => n);
}

/** The B1 crew carrying this hour's restock up, in the first minutes of the hour. */
export function couriers(hour: number, minute: number, roster: readonly RosterNpc[] = ROSTER): RosterNpc[] {
  if (minute >= COURIER_MINUTES) return [];
  return roster.filter((n) => COURIER_UNITS.includes(n.unitId) && isWorking(n, hour, roster)).slice(0, 2);
}

/** Which shops a courier visits this hour (three stops, spread across the couriers). */
export function courierStops(courierIndex: number, hour: number, shopIds: readonly string[]): string[] {
  if (!shopIds.length) return [];
  const start = Math.floor(hash(`route:${hour}:${courierIndex}`) * shopIds.length);
  return [0, 1, 2].map((k) => shopIds[(start + k * 7 + courierIndex * 3) % shopIds.length]);
}

export type LifePlan =
  | { kind: "crew"; person: RosterNpc; unitId: string; tired: boolean; onBreak: boolean }
  | { kind: "arriving" | "leaving"; person: RosterNpc; unitId: string }
  | { kind: "offduty"; person: RosterNpc; tired: boolean }
  | { kind: "courier"; person: RosterNpc; stops: string[] }
  | { kind: "jobless"; person: RosterNpc; fate: Fate }
  /** A patron from outside (or from the residences upstairs) in to shop: data/patrons.ts. */
  | { kind: "patron"; person: RosterNpc; upstairs: boolean };

/** The staff of the shops that closed: out of work, they spend the day in the lobby by CLASSIFIEDS (9 AM to 8 PM). */
export function jobless(hour: number, roster: readonly RosterNpc[] = ROSTER): RosterNpc[] {
  if (hour < 9 || hour >= 20) return [];
  // the founder, partners and the hired have work again; the rest spend their days in the lobby
  return roster.filter((n) => CLOSED_UNITS.has(n.unitId) && ["begging", "crook", "searching"].includes(fateOf(n.id) ?? "searching") && !isAsleep(n, hour, roster) && hash(`${n.id}:out-of-work:${hour}`) < 0.8);
}

/** Everyone who should be walking a floor with these shops at this moment. */
export function floorLife(shopIds: readonly string[], now: Date, roster: readonly RosterNpc[] = ROSTER): LifePlan[] {
  const hour = now.getHours(), minute = now.getMinutes();
  const out: LifePlan[] = [];
  const seen = new Set<string>();
  const add = (p: LifePlan) => { if (seen.has(p.person.id)) return; seen.add(p.person.id); out.push(p); };
  for (const unitId of shopIds) {
    const change = shiftChange(unitId, hour, minute, roster);
    // the outgoing crew keep working until their minute, then walk out
    for (const n of change.leaving) add(minute >= changeMinute(n, hour) ? { kind: "leaving", person: n, unitId } : { kind: "crew", person: n, unitId, tired: true, onBreak: false });
    for (const n of change.arriving) add({ kind: "arriving", person: n, unitId });
    for (const n of crewOnShift(unitId, hour, roster)) {
      add({ kind: "crew", person: n, unitId, tired: isTired(n, hour, minute, roster), onBreak: onBreak(n, hour, minute, roster) });
    }
  }
  couriers(hour, minute, roster).forEach((n, i) => add({ kind: "courier", person: n, stops: courierStops(i, hour, shopIds) }));
  for (const n of jobless(hour, roster)) add({ kind: "jobless", person: n, fate: fateOf(n.id) ?? "searching" });
  for (const n of offDuty(hour, hour >= 8 && hour < 22 ? 22 : 8, roster, new Set([...shopIds, ...CLOSED_UNITS]))) add({ kind: "offduty", person: n, tired: hash(`${n.id}:tired:${hour}`) < 0.4 });
  // patrons in to shop (user, Dec 18): from the street, or down from the residences upstairs
  if (roster === ROSTER) for (const p of patronsInLobby(now, PATRON_WALKERS)) add({ kind: "patron", person: p, upstairs: p.home.kind === "upstairs" });
  return out;
}

/** Entity id for a roster person walking the floor. */
export const lifeId = (rosterId: string) => `life:${rosterId}`;
export const isLifeId = (id: string) => id.startsWith("life:");

/** What someone out on the floor says when you stop them, by what they are doing (from the entity's life signature). */
export function lifeLine(sig: string, unitName: string, tired: boolean, now = new Date()): string {
  const [kind, brk] = sig.split(":");
  const h = now.getHours(), late = h >= 22 || h < 5, morning = h >= 5 && h < 11;
  const pick = (xs: string[]) => xs[(now.getDate() * 7 + h + sig.length) % xs.length];
  if (kind === "jobless") return pick([`Out of work since ${unitName} closed. I check CLASSIFIEDS every hour. Nothing yet.`, `${unitName} shut its doors on us. Still looking.`, "Know anyone hiring? Asking for me."]);
  if (kind === "basement") {
    const room = sig.split(":")[1] ?? "the floor";
    return pick([`On shift down here. ${room} keeps me busy.`, tired ? "Long shift. No windows down here, you lose track." : "Nobody comes down here unless something's wrong. Is something wrong?", `${unitName}. We keep the tower running so you never have to think about us.`, morning ? "Morning checks first. Everything's logged." : "Quiet hour. Logs, coffee, logs."]);
  }
  if (kind === "visiting") return `Just visiting the ${sig.split(":")[1] ?? "neighbors"} family. They make better coffee than I do.`;
  if (kind === "home") return tired ? "Home. Off the clock, finally. Knock next time." : "This is my home. Off the clock, so keep it short.";
  if (kind === "crew" && brk) {
    const job = brk;
    if (job === "fuse") return pick(["B5 Power. Blown fuses on this floor, three of them. Somebody's running heaters again.", "Every fuse I swap is a circuit that stays lit.", late ? "Night call. Dark corridors make people nervous." : "Up from the generators. It's quieter up here."]);
    if (job === "pipe") return pick(["B6 Plumbing. Leaks don't fix themselves.", "Old pipes, new pressure. I'm up here more than I'd like.", "Mind the puddle. I've got it."]);
    if (job === "disaster") return pick(["B3 Disaster Response. Stay back, we have it.", "Keep to the halls and away from the water.", late ? "Night shift is when it always happens." : "We train for this every week. Doesn't make it fun.", "Elevators stay down till we clear it. Use the stairs."]);
    if (job === "air") return pick(["B6 Water & Air. Filters clog fast with gas engines about.", "Clean air is a full-time job in a sealed tower.", "Breathe easy. That's the job."]);
  }
  if (kind === "sweeper") return pick(["B1 Trash. I come up when the floor gets messy. Bin it yourself next time and I sleep more.", "People drop it, I pick it up. Circle of life.", late ? "Night sweep. Fewer feet, cleaner floor." : "Lounges are the worst. Wrappers everywhere.", "Every can in a bin is a minute I get back."]);
  if (kind === "patrol") return pick(["B2 Security. Walking the floor. Keep your hands where your wallet is.", late ? "Quiet floors are where trouble starts." : "Nothing to report. That's how I like it.", "Seen anything I should know about?"]);
  if (kind === "courier" && brk === "b4") return pick(["B4 Vital Supplies. Medicine, water, food. The things you can't run out of.", "Clinic first, always. Then the kitchens.", "Every twenty minutes, rain or blackout."]);
  if (kind === "courier") return pick(["Stock up from the B1 dock. Hourly run, three shops. Mind the trolley.", morning ? "Morning trucks were heavy. Lot of water today." : "Last run's lighter. Shelves are holding up.", "Service elevator's slow again. Every single run.", "Crates up, empties down. That's the job."]);
  if (kind === "builder-crew") return pick(["B1 Construction. Mind the crates, they're heavier than they look.", "Couple more pieces and you're done.", "Measure twice, bolt once.", "Glass walls go up fast. Desks take longer.", late ? "Overtime. Somebody wanted this done tonight." : "Good space. It'll look sharp when we're through."]);
  if (kind === "arriving") return pick([`Shift starts now. Nobody is late at ${unitName}.`, morning ? "First coffee's not even in yet." : "Here we go again.", `On my way in to ${unitName}.`]);
  if (kind === "leaving") return pick(["Done for today. My bed is calling my name.", "Clocked out. Don't ask me anything work-related.", "That's me. See you tomorrow, probably."]);
  if (kind === "offduty") return tired ? "Off today. Just need to sit somewhere warm for a bit." : pick(["Day off. Watching the tower go by.", "Nowhere to be. It's nice.", "Off the clock. Might grab a bite."]);
  if (brk === "true") return pick([`On my break. Ten minutes, then back to ${unitName}.`, "Five minutes of nothing. Don't take it from me.", "Break. Feet up, phone off."]);
  return tired ? pick([`Six hours on my feet. Not long now at ${unitName}.`, "Long shift. Feeling every minute of it."]) : pick([`Can't stop long, ${unitName} is busy.`, `Running for ${unitName}. Catch you later?`, late ? "Night shift. It's quieter, at least." : "Busy one today."]);
}

/** A child at home. */
export function childLine(age: number, h: { surname: string; adults: Array<{ title: string }> }): string {
  const job = h.adults[0]?.title.toLowerCase() ?? "work";
  if (age < 8) return `I am ${age}. My parent is a ${job}. Do you have a snack?`;
  if (age < 13) return `Are you here for my parents? They work all the time. I'm doing homework. Kind of.`;
  return `We live here. ${h.surname} home. My parents are probably at work, the tower never sleeps.`;
}
