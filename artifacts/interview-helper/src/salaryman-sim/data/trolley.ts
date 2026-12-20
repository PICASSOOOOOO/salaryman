/**
 * HAND TROLLEY (Star Citizen's hover trolley, Dec 20 notes): carry up to four B1 dock crates on foot.
 * Hold it in a hand, F on dock crates stacks them on, and at a shop's counter every crate for that
 * shop comes off at once. The stack is kept on the device with the trolley.
 */
import { crateBrand } from "./labor";

export const TROLLEY = "HAND TROLLEY";
export const TROLLEY_CAP = 4;
const KEY = "salaryman.sim.trolley";

export const isTrolley = (it?: string | null) => it === TROLLEY;
export const loadTrolley = (): string[] => {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? "[]"); return Array.isArray(v) ? v.filter((x) => typeof x === "string").slice(0, TROLLEY_CAP) : []; } catch { return []; }
};
export const saveTrolley = (s: string[]) => { try { localStorage.setItem(KEY, JSON.stringify(s.slice(0, TROLLEY_CAP))); } catch { /* storage off */ } };

/** Takes every crate for `brand` off the stack. */
export function unloadFor(stack: string[], brand: string): { left: string[]; n: number } {
  const left = stack.filter((c) => crateBrand(c) !== brand);
  return { left, n: stack.length - left.length };
}
