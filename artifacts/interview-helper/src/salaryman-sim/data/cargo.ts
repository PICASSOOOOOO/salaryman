/**
 * Weight, cargo and passengers (user, Dec 19: "people can ride up to 4; Apes can hold 3 in the back and 1 in front and
 * 2 kids on the side of the front; the Ape truck can carry up to 60 units of whatever; all items have weight so the
 * vehicles have weight capacity").
 * - Every item weighs something, in units (a can of soda 1, a crate 10, a pipe 3), from its name.
 * - Every ride carries up to its own load: a 150 6 (16 with a chrome rack), a golf cart 20, the CARGO TRUCK 60.
 * - Seats: a 150 or a cart takes four people (you and three more); the CARGO TRUCK takes you up front, three in the
 *   back and two kids on the sides of the front.
 */
import { itemKind, type ItemKind } from "./item-kinds";
import { isApe, isCart, type Scooter } from "./vehicles";

const BY_KIND: Record<ItemKind, number> = { drink: 1, food: 1, medicine: 0.2, tool: 2, tech: 1, book: 1, bag: 2, valuable: 0.5, trash: 0.5, other: 1 };
const SPECIAL: Array<[RegExp, number]> = [
  [/^crate for/i, 10],
  [/^hand trolley/i, 6],
  [/crowbar|pipe/i, 3],
  [/\bbat\b/i, 2],
  [/water bottle|clearline/i, 1],
  [/helmet/i, 2],
  [/briefcase|backpack/i, 3],
  [/purse/i, 1],
  [/boombox/i, 4],
  [/fire kit|lockpick|knife|notepad/i, 0.5],
  [/tape|\bcd\b/i, 0.2],
];
/** One item's weight in units. */
export function weightOf(name: string): number {
  for (const [re, w] of SPECIAL) if (re.test(name)) return w;
  return BY_KIND[itemKind(name)];
}
export const loadOf = (items: readonly string[]) => Math.round(items.reduce((a, n) => a + weightOf(n), 0) * 10) / 10;

/** How much a ride carries, in units. */
export function capacityOf(s: Scooter): number {
  if (isApe(s)) return 60;
  if (isCart(s)) return 20;
  return 6 + (s.mods.includes("rack") ? 10 : 0);
}
/** Passenger seats beside the rider: grown-ups, and (on the CARGO TRUCK) the two kids' spots on the front. */
export function seatsOf(s: Scooter): { adults: number; kids: number } {
  if (isApe(s)) return { adults: 3, kids: 2 };
  return { adults: 3, kids: 0 };
}
/** Who is aboard the player's ride right now (life sync leaves them out of the floor). */
export const ABOARD = new Set<string>();
export type Rider = { id: string; name: string; kid?: boolean };
/** Can this person get on? Kids take a kid's spot first, then any grown-up's seat. */
export function hasSeat(s: Scooter, riders: readonly Rider[], kid: boolean): boolean {
  const { adults, kids } = seatsOf(s);
  const k = riders.filter((r) => r.kid).length, a = riders.length - k;
  const kidsOver = Math.max(0, k - kids); // kids past the kid spots sit in grown-up seats
  if (kid && k < kids) return true;
  return a + kidsOver < adults;
}
/** The look string's rider marks: "rider" per grown-up and "kid" per child, for the scene and other players. */
export const riderMods = (riders: readonly Rider[]) => riders.map((r) => (r.kid ? "kid" : "rider"));
