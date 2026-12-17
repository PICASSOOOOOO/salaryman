import type { SimProp } from "../engine/types";
import { BACK, CORE, CORE_Y1, coreBlock } from "./core";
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
  // the main walkway is narrower now that the shops come in toward the middle (west band x 86-101, east 128-142,
  // open across the middle north and south of the elevators); lounges sit in the open middle
  const rug = (id: string, color: string, x: number, y: number, w: number, h: number) => out.push(p(id, "rug", `rug-${color}-${w}x${h}`, x, y, false));
  for (const x of [106, 122]) out.push(p(`sofa-n-${x}`, "seating", "sofa-north", x, 67));
  for (const x of [106, 122]) out.push(p(`sofa-s-${x}`, "seating", "sofa-south", x, 161));
  out.push(p("table-lounge-n", "table", "table-low", 114, 71));
  out.push(p("table-lounge-s", "table", "table-low", 114, 157));
  // no water coolers in the halls (user, Dec 16): they belong in offices and are bought for about ƒ3,000
  // bins take whatever you hold; litter in a bin pays (data/trash.ts). More bins by the lounges and the back corridor.
  for (const [x, y] of [[100, 199], [128, 199], [102, 67], [126, 67], [102, 161], [126, 161], [104, 25], [124, 25]] as const) out.push(p(`bin-${x}-${y}`, "bin", "bin-hall", x, y, true, "trash"));
  out.push(p("directory", "directory", "directory-board", 96, BACK.wall2 + 7, true, "directory"));
  out.push(p("table-n", "table", "table-low", 132, BACK.wall2 + 7));
  // the floor's radio sits on the west lounge; walk up and press F to switch it off or on
  if (floorHasRadio(floorId)) out.push(p("radio", "radio", "radio-lobby", RADIO_SPOT.x, RADIO_SPOT.y, true, "radio"));
  // the lobby gets proper guest seating: two lounges of facing sofas around a low table, near the street doors
  if (floorId === "01") {
    for (const x of [100, 128]) {
      out.push(p(`guest-sofa-a-${x}`, "seating", "sofa-south", x, 184));
      out.push(p(`guest-table-${x}`, "table", "table-low", x, 188));
      out.push(p(`guest-sofa-b-${x}`, "seating", "sofa-north", x, 192));
      out.push(p(`guest-chair-${x}`, "seating", "chair-south", x + (x < 114 ? 6 : -6), 188));
    }
    rug("rug-guest-w", "teal", 102, 188, 6, 5);
    rug("rug-guest-e", "garnet", 126, 188, 6, 5);
  }
  // green sign over the opening into the back corridor (stairs and restrooms)
  out.push(p("exit-sign-corridor", "exit-sign", "exit-sign", Math.floor((BACK.openX0 + BACK.openX1) / 2), BACK.wall2 + 1, false));
  // decor to break up the white floor: patterned rugs under the lounges and around the elevators, planters of greenery,
  // runners down the walkway and darker runners down the service walkways behind the shops
  // the walkways and the ground round the elevators get their own paving (user, Dec 17): warm flagstone down the
  // walkways and halls, a brass-edged terrazzo with an inlaid vine round the elevators
  const pave = (id: string, kind: string, x: number, y: number, w: number, h: number) => out.push(p(id, "paving", `paving-${kind}-${w}x${h}`, x, y, false));
  pave("pave-core", "core", Math.round((CORE.west.back + CORE.east.back) / 2), Math.round((CORE.y0 + CORE_Y1) / 2), CORE.east.back - CORE.west.back + 10, CORE_Y1 - CORE.y0 + 12);
  pave("pave-walk-w", "walk", CORE.west.back - 4, 112, 6, 178);
  pave("pave-walk-e", "walk", CORE.east.back + 4, 112, 6, 178);
  pave("pave-service-w", "walk", 40, 112, 7, 178); // the service walkway between OUTER_X0 and BACK_X0 (tower-floors.ts)
  pave("pave-service-e", "walk", 188, 112, 7, 178);
  // rugs sit only under seating, at real area-rug sizes (user, Dec 17: "rugs are usually not that big")
  rug("rug-lounge-n", "garnet", 114, 69, 9, 6);
  rug("rug-lounge-s", "plum", 114, 159, 9, 6);
  for (const y of [52, 84, 120, 180, 196]) {
    out.push(p(`planter-w-${y}`, "planter", "planter-long", 99, y));
    out.push(p(`planter-e-${y}`, "planter", "planter-long", 129, y));
  }
  rug("rug-lounge-mid-w", "amber", 95, 132, 5, 4);
  rug("rug-lounge-mid-e", "plum", 133, 132, 5, 4);
  // floor lamps by the lounges and framed art along the north wall
  for (const [x, y] of [[100, 67], [128, 67], [100, 161], [128, 161]]) out.push(p(`lamp-${x}-${y}`, "lamp", "floorlamp", x, y));
  for (const [k, x] of [20, 60, 168, 208].entries()) out.push(p(`art-${x}`, "art", `wallart-${k % 4}`, x, BACK.wall2 + 1, false));
  for (const [x, y] of [[95, 133], [133, 133]]) out.push(p(`armchair-${x}`, "seating", "chair-south", x, y));
  // the halls are named, like streets: signs hang from the ceiling so nobody gets lost on a floor this big
  const hall = (word: string, x: number, y: number, k: number) => out.push(p(`hallsign-${word}-${k}`, "sign", `hallsign-${word}`, x, y, false));
  hall("north", 114, BACK.wall2 + 8, 0);
  hall("north", 40, BACK.wall2 + 3, 1); hall("north", 188, BACK.wall2 + 3, 2);
  for (const [k, y] of [66, 115, 157, 195].entries()) { hall("west", 99, y, k); hall("east", 129, y, k); }
  hall("south", 114, 152, 0); hall("south", 96, 204, 1); hall("south", 132, 204, 2);
  // restrooms: a row of stalls along the back wall and sinks by the door. A stall is a real break (see TOILET_BREAK_MS).
  for (const id of ["restroom-n", "restroom-s"]) {
    const b = coreBlock(id);
    if (!b) continue;
    for (let k = 0; k < 2; k++) out.push(p(`toilet-${id}-${k}`, "toilet", "toilet", b.x0 + 4 + k * 8, 3, true, "toilet"));
    for (let k = 0; k < 2; k++) out.push(p(`sink-${id}-${k}`, "sink", "sink", b.x0 + 5 + k * 7, b.y1 - 3));
  }
  // restroom signs hang off the corridor wall like street signs, beside each restroom door
  for (const [id, word] of [["restroom-n", "hommes"], ["restroom-s", "femmes"]] as const) {
    const b = coreBlock(id);
    if (b) out.push(p(`bladesign-${word}`, "sign", `bladesign-${word}`, b.doorX + 3, BACK.wall1 + 1, false));
  }
  return out;
}
