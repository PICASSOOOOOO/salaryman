import type { SimProp } from "../engine/types";
import { PLATE } from "./tower-floors";
import { CORE, CORE_X1, coreBlock } from "./core";

/**
 * Basic furniture and exits for every floor on the shared plate: sofas, water coolers, bins, a directory board,
 * green EXIT signs over the stairwell doors, and an emergency door at each end of the concourse that leads to the stairs.
 * Everything sits on the rows between the suite doors and the lift lobby, so no route is blocked.
 */
export function floorFurnishing(floorId: string): SimProp[] {
  const MID = Math.floor((PLATE.hallTop + PLATE.hallBottom) / 2);
  const p = (id: string, kind: string, sprite: string, x: number, y: number, solid = true, interaction?: SimProp["interaction"]): SimProp => ({ id: `${id}-${floorId}`, kind, sprite, x, y, solid, ...(interaction ? { interaction } : {}) });
  const out: SimProp[] = [];
  const NY = PLATE.hallTop + 6;
  const SY = PLATE.hallBottom - 6;
  for (const x of [88, 140, 322, 372]) { out.push(p(`sofa-n-${x}`, "seating", "sofa-north", x, NY)); }
  for (const x of [96, 364]) { out.push(p(`sofa-s-${x}`, "seating", "sofa-south", x, SY)); }
  for (const x of [150, 310]) out.push(p(`cooler-${x}`, "cooler", "cooler-hall", x, NY));
  for (const x of [34, 226 + 40, 430]) out.push(p(`bin-${x}`, "bin", "bin-hall", x, SY));
  // cash machines (BANCO OMBRA) and VEND KING machines in several nooks, so nobody crosses the whole plate for a snack
  for (const x of [30, 140, 330, 430]) {
    out.push(p(`atm-n-${x}`, "atm", "atm-lobby", x, PLATE.hallTop, true, "atm"));
    out.push(p(`vend-n-${x}`, "vending", "vending-lobby", x + 2, PLATE.hallTop, true, "vending"));
    out.push(p(`atm-s-${x}`, "atm", "atm-lobby", x, PLATE.hallBottom, true, "atm"));
    out.push(p(`vend-s-${x}`, "vending", "vending-lobby", x + 2, PLATE.hallBottom, true, "vending"));
  }
  out.push(p("directory", "directory", "directory-board", CORE_X1 + 3, MID - 8));
  out.push(p("table-n", "table", "table-low", 114, NY));
  // emergency doors at the ends of the concourse open the stairs
  out.push(p("fire-west", "exit", "fire-door", 3, MID, true, "stairs"));
  if (floorId !== "01") out.push(p("fire-east", "exit", "fire-door", PLATE.width - 4, MID, true, "stairs"));
  // green EXIT signs over both stairwells
  for (const id of ["stairwell-1", "stairwell-2"]) {
    const b = coreBlock(id);
    if (b) out.push(p(`exit-sign-${id}`, "exit-sign", "exit-sign", b.doorX, b.doorY + (b.doorY < MID ? 1 : -1), false));
  }
  void CORE;
  return out;
}
