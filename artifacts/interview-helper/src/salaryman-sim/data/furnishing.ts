import type { SimProp } from "../engine/types";
import { BACK, coreBlock } from "./core";
import { floorHasRadio, RADIO_SPOT } from "./radio-spot";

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
  for (const x of [80, 148]) out.push(p(`sofa-n-${x}`, "seating", "sofa-north", x, BACK.wall2 + 32));
  for (const x of [80, 148]) out.push(p(`sofa-s-${x}`, "seating", "sofa-south", x, 161));
  for (const x of [70, 159]) out.push(p(`cooler-${x}`, "cooler", "cooler-hall", x, 115, true, "cooler"));
  for (const x of [67, 161]) out.push(p(`bin-${x}`, "bin", "bin-hall", x, 224));
  out.push(p("directory", "directory", "directory-board", 88, BACK.wall2 + 6, true, "directory"));
  out.push(p("table-n", "table", "table-low", 142, BACK.wall2 + 6));
  // the floor's radio sits on the west lounge; walk up and press F to switch it off or on
  if (floorHasRadio(floorId)) out.push(p("radio", "radio", "radio-lobby", RADIO_SPOT.x, RADIO_SPOT.y, true, "radio"));
  // the lobby gets proper guest seating: two lounges of facing sofas around a low table, near the street doors
  if (floorId === "01") {
    for (const x of [80, 148]) {
      out.push(p(`guest-sofa-a-${x}`, "seating", "sofa-south", x, 184));
      out.push(p(`guest-table-${x}`, "table", "table-low", x, 188));
      out.push(p(`guest-sofa-b-${x}`, "seating", "sofa-north", x, 192));
      out.push(p(`guest-chair-${x}`, "seating", "chair-south", x + (x < 114 ? -8 : 8), 188));
    }
    out.push(p("rug-guest-w", "rug", "rug-teal-16x14", 80, 188, false));
    out.push(p("rug-guest-e", "rug", "rug-garnet-16x14", 148, 188, false));
  }
  // green sign over the opening into the back corridor (stairs and restrooms)
  out.push(p("exit-sign-corridor", "exit-sign", "exit-sign", Math.floor((BACK.openX0 + BACK.openX1) / 2), BACK.wall2 + 1, false));
  // decor to break up the white floor: patterned rugs under the lounges and around the elevators, long planters of
  // greenery down the walkway, and neon floor inlays along the shop fronts (rugs and inlays are flat: you walk over them)
  const rug = (id: string, color: string, x: number, y: number, w: number, h: number) => out.push(p(id, "rug", `rug-${color}-${w}x${h}`, x, y, false));
  rug("rug-lounge-nw", "garnet", 80, BACK.wall2 + 32, 14, 9);
  rug("rug-lounge-ne", "teal", 148, BACK.wall2 + 32, 14, 9);
  rug("rug-lounge-sw", "plum", 80, 161, 14, 9);
  rug("rug-lounge-se", "amber", 148, 161, 14, 9);
  rug("rug-core-n", "indigo", 114, 97, 32, 8);
  rug("rug-core-s", "indigo", 114, 133, 32, 8);
  for (const y of [52, 84, 144, 180, 211]) {
    out.push(p(`planter-w-${y}`, "planter", "planter-long", 87, y));
    out.push(p(`planter-e-${y}`, "planter", "planter-long", 141, y));
  }
  // runners down both sides of the walkway, a long rug in front of the back corridor, and lounge corners
  rug("rug-runner-w", "garnet", 72, 132, 5, 150);
  rug("rug-runner-e", "garnet", 157, 132, 5, 150);
  rug("rug-corridor", "teal", 114, BACK.wall2 + 6, 40, 6);
  rug("rug-lounge-mid-w", "amber", 84, 132, 10, 12);
  rug("rug-lounge-mid-e", "plum", 144, 132, 10, 12);
  // floor lamps by the lounges and framed art along the corridor wall
  for (const [x, y] of [[73, BACK.wall2 + 32], [155, BACK.wall2 + 32], [73, 161], [155, 161]]) out.push(p(`lamp-${x}-${y}`, "lamp", "floorlamp", x, y));
  for (const [k, x] of [64, 86, 142, 164].entries()) out.push(p(`art-${x}`, "art", `wallart-${k % 4}`, x, BACK.wall2 + 1, false));
  for (const [x, y] of [[80, 132], [148, 132]]) out.push(p(`armchair-${x}`, "seating", "chair-south", x, y));
  // the halls are named, like streets: signs hang from the ceiling so nobody gets lost on a floor this big
  const hall = (word: string, x: number, y: number, k: number) => out.push(p(`hallsign-${word}-${k}`, "sign", `hallsign-${word}`, x, y, false));
  hall("north", 114, BACK.wall2 + 11, 0);
  hall("north", 93, BACK.wall2 + 21, 1); hall("north", 135, BACK.wall2 + 21, 2);
  for (const [k, y] of [66, 114, 157, 195].entries()) { hall("west", 68, y, k); hall("east", 161, y, k); }
  hall("south", 114, 152, 0); hall("south", 95, 204, 1); hall("south", 133, 204, 2);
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
