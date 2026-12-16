import type { SimProp } from "../engine/types";
import { BACK } from "./core";

/**
 * Basic furniture and exits for every floor on the shared plate: sofas, water coolers, bins, a directory board,
 * and a green STAIRS / EXIT sign over the opening that leads into the back corridor.
 * Everything sits off the main routes between the unit doors, the elevators and that opening.
 */
export function floorFurnishing(floorId: string): SimProp[] {
  const p = (id: string, kind: string, sprite: string, x: number, y: number, solid = true, interaction?: SimProp["interaction"]): SimProp => ({ id: `${id}-${floorId}`, kind, sprite, x, y, solid, ...(interaction ? { interaction } : {}) });
  const out: SimProp[] = [];
  for (const x of [112, 222]) out.push(p(`sofa-n-${x}`, "seating", "sofa-north", x, 100));
  for (const x of [112, 222]) out.push(p(`sofa-s-${x}`, "seating", "sofa-south", x, 236));
  for (const x of [100, 234]) out.push(p(`cooler-${x}`, "cooler", "cooler-hall", x, 167));
  for (const x of [96, 238]) out.push(p(`bin-${x}`, "bin", "bin-hall", x, 328));
  out.push(p("directory", "directory", "directory-board", 128, BACK.wall2 + 8));
  out.push(p("table-n", "table", "table-low", 206, BACK.wall2 + 8));
  // green sign over the opening into the back corridor (stairs and restrooms)
  out.push(p("exit-sign-corridor", "exit-sign", "exit-sign", Math.floor((BACK.openX0 + BACK.openX1) / 2), BACK.wall2 + 1, false));
  return out;
}
