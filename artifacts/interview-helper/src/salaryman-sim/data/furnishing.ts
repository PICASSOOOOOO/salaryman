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
  for (const x of [84, 156]) out.push(p(`sofa-n-${x}`, "seating", "sofa-north", x, BACK.wall2 + 34));
  for (const x of [84, 156]) out.push(p(`sofa-s-${x}`, "seating", "sofa-south", x, 170));
  for (const x of [74, 167]) out.push(p(`cooler-${x}`, "cooler", "cooler-hall", x, 121, true, "cooler"));
  for (const x of [71, 170]) out.push(p(`bin-${x}`, "bin", "bin-hall", x, 236));
  out.push(p("directory", "directory", "directory-board", 93, BACK.wall2 + 6, true, "directory"));
  out.push(p("table-n", "table", "table-low", 149, BACK.wall2 + 6));
  // green sign over the opening into the back corridor (stairs and restrooms)
  out.push(p("exit-sign-corridor", "exit-sign", "exit-sign", Math.floor((BACK.openX0 + BACK.openX1) / 2), BACK.wall2 + 1, false));
  // decor to break up the white floor: patterned rugs under the lounges and around the elevators, long planters of
  // greenery down the walkway, and neon floor inlays along the shop fronts (rugs and inlays are flat: you walk over them)
  const rug = (id: string, color: string, x: number, y: number, w: number, h: number) => out.push(p(id, "rug", `rug-${color}-${w}x${h}`, x, y, false));
  rug("rug-lounge-nw", "garnet", 84, BACK.wall2 + 34, 14, 9);
  rug("rug-lounge-ne", "teal", 156, BACK.wall2 + 34, 14, 9);
  rug("rug-lounge-sw", "plum", 84, 170, 14, 9);
  rug("rug-lounge-se", "amber", 156, 170, 14, 9);
  rug("rug-core-n", "indigo", 120, 102, 34, 8);
  rug("rug-core-s", "indigo", 120, 140, 34, 8);
  for (const y of [55, 88, 152, 190, 222]) {
    out.push(p(`planter-w-${y}`, "planter", "planter-long", 92, y));
    out.push(p(`planter-e-${y}`, "planter", "planter-long", 148, y));
  }
  for (const x of [66, 175]) out.push(p(`inlay-${x}`, "inlay", x < 120 ? "inlay-magenta" : "inlay-cyan", x, 139, false));
  // the halls are named, like streets: signs hang from the ceiling so nobody gets lost on a floor this big
  const hall = (word: string, x: number, y: number, k: number) => out.push(p(`hallsign-${word}-${k}`, "sign", `hallsign-${word}`, x, y, false));
  hall("north", 120, BACK.wall2 + 12, 0);
  hall("north", 98, BACK.wall2 + 22, 1); hall("north", 142, BACK.wall2 + 22, 2);
  for (const [k, y] of [70, 120, 165, 205].entries()) { hall("west", 72, y, k); hall("east", 169, y, k); }
  hall("south", 120, 160, 0); hall("south", 100, 215, 1); hall("south", 140, 215, 2);
  // restrooms: a row of stalls along the back wall and sinks by the door. A stall is a real break (see TOILET_BREAK_MS).
  for (const id of ["restroom-n", "restroom-s"]) {
    const b = coreBlock(id);
    if (!b) continue;
    for (let k = 0; k < 4; k++) out.push(p(`toilet-${id}-${k}`, "toilet", "toilet", b.x0 + 4 + k * 8, 3, true, "toilet"));
    for (let k = 0; k < 3; k++) out.push(p(`sink-${id}-${k}`, "sink", "sink", b.x0 + 7 + k * 9, b.y1 - 4));
  }
  // restroom signs hang off the corridor wall like street signs, beside each restroom door
  for (const [id, word] of [["restroom-n", "hommes"], ["restroom-s", "femmes"]] as const) {
    const b = coreBlock(id);
    if (b) out.push(p(`bladesign-${word}`, "sign", `bladesign-${word}`, b.doorX + 3, BACK.wall1 + 1, false));
  }
  return out;
}
