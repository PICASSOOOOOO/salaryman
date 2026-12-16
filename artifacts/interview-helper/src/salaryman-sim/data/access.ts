/**
 * Privacy. Doors are how an office sim shows rank: managers (and above) have private offices behind
 * locked doors. A private office opens for its owner (fingerprint: you are that person) and for the people
 * above them in the chain of command; everyone else knocks and may be let in, depending on who is inside,
 * whether they are at work, and their temper.
 */
import { ROSTER, type RosterNpc } from "./roster";
import { chainOf } from "./roster";
import { isAsleep, isWorking } from "./lives";

/** The manager's private office sits at the back of the shop, centred behind the counter. The shift lead's desk is right outside its door, so the crew stays together and the floor space is shared. */
export const OFFICE = { dx: -13, width: 26, depth: 14 } as const;
export const officeDoorId = (unitId: string) => `office-${unitId}`;
export const officeOwnerId = (unitId: string) => `npc:${unitId}:manager`;

/** May this person walk straight in? The owner, or anyone above them in the chain of command. Staff below never. */
export function mayEnter(visitorId: string, ownerId: string, roster: readonly RosterNpc[] = ROSTER): boolean {
  if (visitorId === ownerId) return true;
  return chainOf(ownerId, roster).some((n) => n.id === visitorId);
}

export type Answer = { admit: boolean; line: string };
/** What happens when someone knocks on a private office door right now. */
export function answerKnock(owner: RosterNpc, hour: number): Answer {
  if (isAsleep(owner, hour)) return { admit: false, line: "NO ANSWER" };
  if (!isWorking(owner, hour)) return { admit: false, line: "NO ANSWER · NOT IN" };
  switch (owner.personality.temper) {
    case "warm": case "calm": return { admit: true, line: `COME IN · ${owner.name.toUpperCase()}` };
    case "brisk": return { admit: true, line: "MAKE IT QUICK" };
    case "dry": return { admit: false, line: "NOT NOW" };
    case "anxious": return { admit: false, line: "WHO IS IT? ... GO AWAY" };
    default: return { admit: false, line: "BY APPOINTMENT ONLY" };
  }
}
