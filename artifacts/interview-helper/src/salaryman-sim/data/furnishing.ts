import type { SimProp } from "../engine/types";
import { BACK, CORE, CORE_Y1, coreBlock } from "./core";
import { X, Y } from "./plate-cuts";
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
  for (const x of [106, 122]) out.push(p(`sofa-n-${x}`, "seating", "sofa-north", X(x), Y(67)));
  for (const x of [106, 122]) out.push(p(`sofa-s-${x}`, "seating", "sofa-south", X(x), Y(161)));
  out.push(p("table-lounge-n", "table", "table-low", X(114), Y(71)));
  out.push(p("table-lounge-s", "table", "table-low", X(114), Y(157)));
  // no water coolers in the halls (user, Dec 16): they belong in offices and are bought for about ƒ3,000
  // bins take whatever you hold; litter in a bin pays (data/trash.ts). More bins by the lounges and the back corridor.
  for (const [x, y] of [[100, 199], [128, 199], [102, 67], [126, 67], [102, 161], [126, 161], [104, 25], [124, 25]] as const) out.push(p(`bin-${x}-${y}`, "bin", "bin-hall", X(x), Y(y), true, "trash"));
  out.push(p("directory", "directory", "directory-board", X(96), BACK.wall2 + 7, true, "directory"));
  // two public PAY COOLERS a floor, by the lounges (user, Dec 18: "carefully placed water coolers in the public should cost money")
  out.push(p("paycooler-n", "cooler", "cooler-pay", X(128), Y(67), true, "cooler"));
  out.push(p("paycooler-s", "cooler", "cooler-pay", X(100), Y(161), true, "cooler"));
  out.push(p("table-n", "table", "table-low", X(132), BACK.wall2 + 7));
  // the floor's radio sits on the west lounge; walk up and press F to switch it off or on
  if (floorHasRadio(floorId)) {
    out.push(p("radio", "radio", "radio-lobby", RADIO_SPOT.x, RADIO_SPOT.y, true, "radio"));
    // the 80s tower (user, Dec 17): radios and CRT TVs everywhere, all playing the station
    out.push(p("radio-e", "radio", "radio-lobby", X(131), Y(128), true, "radio"));
    out.push(p("radio-back", "radio", "radio-lobby", X(132), BACK.wall2 + 6, true, "radio"));
    // people play radios all over the floor (user, Dec 17: "we need music on more radios, people playing radios
    // throughout the floor"): boomboxes set down along the service walkways and the west-east hall, never blocking
    for (const [rx, ry] of [[40, 30], [40, 75], [40, 160], [40, 200], [188, 30], [188, 75], [188, 160], [188, 200], [62, 115], [166, 115], [100, 150], [128, 80]] as const) {
      out.push(p(`radio-${rx}-${ry}`, "radio", "radio-lobby", X(rx), Y(ry), false, "radio"));
    }
    // cash machines out along the service walkways too (user, Dec 18: "more ATMs around the outer parts of the floors;
    // hard to get money out if I have to keep running to get it"): four a side, against the walkway's outer edge
    for (const ay of [52, 100, 140, 182] as const) {
      out.push(p(`atm-svc-w-${ay}`, "atm", "atm-lobby-e", X(37), Y(ay), true, "atm"));
      out.push(p(`atm-svc-e-${ay}`, "atm", "atm-lobby-w", X(191), Y(ay), true, "atm"));
    }
    out.push(p("tv-lounge-n", "tv", "crt-tv", X(114), Y(64), true, "radio"));
    out.push(p("tv-lounge-s", "tv", "crt-tv", X(114), Y(164), true, "radio"));
    if (floorId === "01") for (const x of [100, 128]) out.push(p(`tv-guest-${x}`, "tv", "crt-tv", X(x), Y(181), true, "radio"));
  }
  // the lobby gets proper guest seating: two lounges of facing sofas around a low table, near the street doors
  if (floorId === "01") {
    for (const x of [100, 128]) {
      out.push(p(`guest-sofa-a-${x}`, "seating", "sofa-south", X(x), Y(184)));
      out.push(p(`guest-table-${x}`, "table", "table-low", X(x), Y(188)));
      out.push(p(`guest-sofa-b-${x}`, "seating", "sofa-north", X(x), Y(192)));
      out.push(p(`guest-chair-${x}`, "seating", "chair-south", X(x + (x < 114 ? 6 : -6)), Y(188)));
    }
    rug("rug-guest-w", "teal", X(102), Y(188), 6, 5);
    rug("rug-guest-e", "garnet", X(126), Y(188), 6, 5);
  }
  // the middle of the hall is a place, not a gap (user, Dec 22-23: "we need to upgrade our art"): stone columns march down
  // both sides, a planted garden court to the north, and to the south the lobby's fountain (a second garden upstairs).
  // Beds of low planting, never potted trees.
  for (const y of [36, 50, 78, 92, 146, 168, 178, 198]) for (const x of [103, 125]) out.push(p(`column-${x}-${y}`, "column", "column", X(x), Y(y)));
  const court = (id: string, sprite: string, foot: string, cx: number, cy: number, rx: number, ry: number, round = false) => {
    out.push(p(id, "decor", sprite, cx, cy));
    for (let dx = -rx; dx <= rx; dx++) for (let dy = -ry; dy <= ry; dy++) if ((dx || dy) && (!round || Math.hypot(dx, dy) < rx + 0.45)) out.push(p(`${id}-${dx}-${dy}`, "decor", foot, cx + dx, cy + dy));
    for (const dy of [-2, 2]) { out.push(p(`${id}-bench-w${dy}`, "seating", "bench-west", cx - rx - 3, cy + dy)); out.push(p(`${id}-bench-e${dy}`, "seating", "bench-east", cx + rx + 3, cy + dy)); }
  };
  court("garden-n", "gardenbed-9x5", "footprint-green", X(114), Y(47), 4, 2);
  // a chess table between the garden benches on each side, for anyone
  for (const dx of [-7, 7]) out.push(p(`chess-${dx}`, "table", "chess-table", X(114) + dx, Y(47), true, "chess"));
  if (floorId === "01") court("fountain", "fountain", "footprint-water", X(114), Y(172), 3, 3, true);
  else court("garden-s", "gardenbed-9x5", "footprint-green", X(114), Y(176), 4, 2);
  // green sign over the opening into the back corridor (stairs and restrooms)
  out.push(p("exit-sign-corridor", "exit-sign", "exit-sign", Math.floor((BACK.openX0 + BACK.openX1) / 2), BACK.wall2 + 1, false));
  // decor to break up the white floor: patterned rugs under the lounges and around the elevators, planters of greenery,
  // runners down the walkway and darker runners down the service walkways behind the shops
  // the walkways and the ground round the elevators get their own paving (user, Dec 17): warm flagstone down the
  // walkways and halls, a brass-edged terrazzo with an inlaid vine round the elevators
  const pave = (id: string, kind: string, x: number, y: number, w: number, h: number) => out.push(p(id, "paving", `paving-${kind}-${w}x${h}`, x, y, false));
  pave("pave-core", "core", Math.round((CORE.west.back + CORE.east.back) / 2), Math.round((CORE.y0 + CORE_Y1) / 2), CORE.east.back - CORE.west.back + 10, CORE_Y1 - CORE.y0 + 12);
  pave("pave-walk-w", "walk", CORE.west.back - 4, Y(112), 6, 170);
  pave("pave-walk-e", "walk", CORE.east.back + 4, Y(112), 6, 170);
  pave("pave-service-w", "walk", X(40), Y(112), 7, 170); // the service walkway between OUTER_X0 and BACK_X0 (tower-floors.ts)
  pave("pave-service-e", "walk", X(188), Y(112), 7, 170);
  // ceiling pendants are where the light comes from (user, Dec 17): over the walkways every so often, over the
  // lounges and the elevator lobby; the floor between them falls into shade
  const pendant = (id: string, x: number, y: number) => out.push(p(`pendant-${id}`, "light", "pendant", x, y, false));
  for (const y of [34, 58, 82, 146, 170, 194]) { pendant(`w-${y}`, CORE.west.back - 4, Y(y)); pendant(`e-${y}`, CORE.east.back + 4, Y(y)); }
  for (const y of [46, 100, 160, 205]) { pendant(`sw-${y}`, X(40), Y(y)); pendant(`se-${y}`, X(188), Y(y)); }
  pendant("lounge-n", X(114), Y(69)); pendant("lounge-s", X(114), Y(159));
  pendant("core-n", X(114), CORE.y0 + 2); pendant("core-s", X(114), CORE_Y1 - 2);
  pendant("corridor", X(114), BACK.wall2 + 4);
  if (floorId === "01") { pendant("guest-w", X(100), Y(188)); pendant("guest-e", X(128), Y(188)); }
  // rugs sit only under seating, at real area-rug sizes (user, Dec 17: "rugs are usually not that big")
  rug("rug-lounge-n", "garnet", X(114), Y(69), 9, 6);
  rug("rug-lounge-s", "plum", X(114), Y(159), 9, 6);
  for (const y of [52, 84, 120, 180, 196]) {
    out.push(p(`planter-w-${y}`, "planter", "planter-long", X(99), Y(y)));
    out.push(p(`planter-e-${y}`, "planter", "planter-long", X(129), Y(y)));
  }
  rug("rug-lounge-mid-w", "amber", X(95), Y(132), 5, 4);
  rug("rug-lounge-mid-e", "plum", X(133), Y(132), 5, 4);
  // floor lamps by the lounges and framed art along the north wall
  for (const [x, y] of [[100, 67], [128, 67], [100, 161], [128, 161]]) out.push(p(`lamp-${x}-${y}`, "lamp", "floorlamp", X(x), Y(y)));
  for (const [k, x] of [20, 60, 168, 208].entries()) out.push(p(`art-${x}`, "art", `wallart-${k % 4}`, X(x), BACK.wall2 + 1, false));
  for (const [x, y] of [[95, 133], [133, 133]]) out.push(p(`armchair-${x}`, "seating", "chair-south", X(x), Y(y)));
  // the halls are named, like streets: signs hang from the ceiling so nobody gets lost on a floor this big
  const hall = (word: string, x: number, y: number, k: number) => out.push(p(`hallsign-${word}-${k}`, "sign", `hallsign-${word}`, x, y, false));
  hall("north", X(114), BACK.wall2 + 8, 0);
  hall("north", X(40), BACK.wall2 + 3, 1); hall("north", X(188), BACK.wall2 + 3, 2);
  for (const [k, y] of [66, 115, 157, 195].entries()) { hall("west", X(99), Y(y), k); hall("east", X(129), Y(y), k); }
  hall("south", X(114), Y(152), 0); hall("south", X(96), Y(204), 1); hall("south", X(132), Y(204), 2);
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
