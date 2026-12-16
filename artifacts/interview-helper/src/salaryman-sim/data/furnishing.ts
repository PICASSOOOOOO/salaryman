import type { SimProp } from "../engine/types";
import { BACK, coreBlock } from "./core";

/**
 * Basic furniture and exits for every floor on the shared plate: sofas, water coolers, bins, a directory board,
 * and a green STAIRS / EXIT sign over the opening that leads into the back corridor.
 * Everything sits off the main routes between the unit doors, the elevators and that opening.
 */
/** Five real minutes in a stall: a proper break that brings back a heart. Leave early and you get the share you sat out. */
export const TOILET_BREAK_MS = 5 * 60 * 1000;
export const TOILET_QUARTERS = 4;

export function floorFurnishing(floorId: string): SimProp[] {
  const p = (id: string, kind: string, sprite: string, x: number, y: number, solid = true, interaction?: SimProp["interaction"]): SimProp => ({ id: `${id}-${floorId}`, kind, sprite, x, y, solid, ...(interaction ? { interaction } : {}) });
  const out: SimProp[] = [];
  for (const x of [99, 184]) out.push(p(`sofa-n-${x}`, "seating", "sofa-north", x, BACK.wall2 + 40));
  for (const x of [99, 184]) out.push(p(`sofa-s-${x}`, "seating", "sofa-south", x, 200));
  for (const x of [87, 196]) out.push(p(`cooler-${x}`, "cooler", "cooler-hall", x, 142, true, "cooler"));
  for (const x of [83, 200]) out.push(p(`bin-${x}`, "bin", "bin-hall", x, 278));
  out.push(p("directory", "directory", "directory-board", 109, BACK.wall2 + 7, true, "directory"));
  out.push(p("table-n", "table", "table-low", 175, BACK.wall2 + 7));
  // green sign over the opening into the back corridor (stairs and restrooms)
  out.push(p("exit-sign-corridor", "exit-sign", "exit-sign", Math.floor((BACK.openX0 + BACK.openX1) / 2), BACK.wall2 + 1, false));
  // restrooms: a row of stalls along the back wall and sinks by the door. A stall is a real break (see TOILET_BREAK_MS).
  for (const id of ["restroom-n", "restroom-s"]) {
    const b = coreBlock(id);
    if (!b) continue;
    for (let k = 0; k < 4; k++) out.push(p(`toilet-${id}-${k}`, "toilet", "toilet", b.x0 + 5 + k * 9, 3, true, "toilet"));
    for (let k = 0; k < 3; k++) out.push(p(`sink-${id}-${k}`, "sink", "sink", b.x0 + 8 + k * 10, b.y1 - 4));
  }
  // restroom signs hang off the corridor wall like street signs, beside each restroom door
  for (const [id, word] of [["restroom-n", "hommes"], ["restroom-s", "femmes"]] as const) {
    const b = coreBlock(id);
    if (b) out.push(p(`bladesign-${word}`, "sign", `bladesign-${word}`, b.doorX + 3, BACK.wall1 + 1, false));
  }
  return out;
}
