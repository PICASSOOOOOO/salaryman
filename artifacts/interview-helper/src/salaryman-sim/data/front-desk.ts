import { ROSTER } from "./roster";
/**
 * The front desk runs around the clock in three shifts (user, Dec 16: "who replaces Mara?").
 * Day 6 AM-2 PM Mara Chen, evening 2-10 PM Yuki Lopes, night 10 PM-6 AM Mira Park (the Lobby Desk crew).
 * Each tells you where they live when asked; Mara earns well and has an apartment on 12.
 */
export type DeskShift = { name: string; portrait: string; home: string; shift: "day" | "evening" | "night" };
const rosterFace = (name: string) => ROSTER.find((p) => p.name === name);
export function frontDesk(hour: number): DeskShift {
  if (hour >= 6 && hour < 14) return { name: "Mara Chen", portrait: "Reception", shift: "day", home: "An apartment on twelve. One bedroom, a window over the street, a plant I keep forgetting to water. Reception pays better than people think." };
  if (hour >= 14 && hour < 22) return { name: "Yuki Lopes", portrait: rosterFace("Yuki Lopes")?.id ?? "Reception", shift: "evening", home: "A bunk at Bunk 69, right here in the lobby. Mara says it builds character. I am saving for a hotel room on thirteen." };
  return { name: "Mira Park", portrait: rosterFace("Mira Park")?.id ?? "Reception", shift: "night", home: "Fourteen, the overflow hostel. I sleep while you are all at work. It is quieter that way." };
}
/** The face to register for a desk portrait that comes from the roster. */
export const deskFace = (name: string) => rosterFace(name)?.face;
