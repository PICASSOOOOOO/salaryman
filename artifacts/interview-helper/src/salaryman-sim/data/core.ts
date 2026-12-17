import { X, Y } from "./plate-cuts";
/**
 * The building core: real rooms taking real floor tiles, stacked at the same spot on every floor.
 * Nothing is drawn that does not fit. The shafts, stairwells, restrooms, storage and the two
 * vertical utility risers (power and water, basement to roof) each own a block of the plate, so
 * the space left for suites is what remains.
 *
 * Two banks face each other across a north-south aisle in the middle of the floor: three elevators
 * on the west side, three on the east side, doors facing each other. Walk in from the street and you
 * see an elevator wall on either side of you, and the STAIRS / EXIT corridor straight ahead at the
 * back. Blocks share their walls; a block's "front" wall is the one on the aisle.
 */
export const CORE = {
  y0: Y(105),
  pitch: 6,
  west: { back: X(102), front: X(107) },
  east: { front: X(122), back: X(127) },
} as const;
export const CORE_Y1 = CORE.y0 + 3 * CORE.pitch;

export type CoreKind = "elevator" | "service_elevator" | "stairwell" | "restroom" | "storage" | "power_riser" | "water_riser";
export type CoreBlock = {
  id: string;
  kind: CoreKind;
  side: "n" | "s";
  slot: number;
  x0: number; x1: number; y0: number; y1: number;
  /** the tile on the front wall where its door, elevator doors or stair entry sit */
  doorX: number; doorY: number;
  /** staff only: a keycard door, never a free tile */
  staffOnly: boolean;
};

/** The back strip: rooms against the north wall, doors opening south onto the back corridor. */
// half the size it was (user, Dec 16): shallow rooms, a short narrow corridor, centered; the back corners are suites
export const BACK = { wall1: Y(11), wall2: Y(18), corridorY0: Y(12), corridorY1: Y(17), openX0: X(108), openX1: X(120), x0: X(57), x1: X(171) } as const;
// left to right, as on the approved plan: STAIRS · SERVICE ELEV 1 · HOMMES · FEMMES · SERVICE ELEV 2 · STAIRS
// (the risers and a storeroom fill the gaps between them, behind keycard doors)
const BACK_ROOMS: Array<[string, CoreKind, "n" | "s", number, number, boolean]> = [
  ["stairwell-1", "stairwell", "n", X(57), X(73), false],
  ["power-riser", "power_riser", "n", X(73), X(77), true],
  ["service-elevator", "service_elevator", "n", X(77), X(95), true],
  ["restroom-n", "restroom", "n", X(95), X(112), false],
  ["storage-n", "storage", "n", X(112), X(119), true],
  ["restroom-s", "restroom", "s", X(119), X(136), false],
  ["service-elevator-2", "service_elevator", "s", X(136), X(154), true],
  ["water-riser", "water_riser", "s", X(154), X(157), true],
  ["stairwell-2", "stairwell", "s", X(157), X(171), false],
];

/** Elevator banks: side "n" is the west bank (doors face east), side "s" the east bank (doors face west). */
function build(side: "n" | "s"): CoreBlock[] {
  const ids = side === "n" ? ["E1", "E2", "E3"] : ["E4", "E5", "E6"];
  return ids.map((id, slot) => {
    const west = side === "n";
    const y0 = CORE.y0 + slot * CORE.pitch;
    return {
      id, kind: "elevator" as const, side, slot, staffOnly: false,
      x0: west ? CORE.west.back : CORE.east.front,
      x1: west ? CORE.west.front : CORE.east.back,
      y0, y1: y0 + CORE.pitch,
      doorX: west ? CORE.west.front : CORE.east.front,
      doorY: y0 + CORE.pitch / 2,
    };
  });
}
const backBlocks: CoreBlock[] = BACK_ROOMS.map(([id, kind, side, x0, x1, staffOnly], slot) => ({
  id, kind, side, slot, staffOnly, x0, x1, y0: 0, y1: BACK.wall1, doorX: Math.floor((x0 + x1) / 2), doorY: BACK.wall1,
}));

export const CORE_BLOCKS: readonly CoreBlock[] = [...build("n"), ...build("s"), ...backBlocks];
export const coreBlock = (id: string) => CORE_BLOCKS.find((b) => b.id === id);
export const CORE_X1 = CORE.east.back;
/** The elevator aisle: the open space between the two banks, running north and south. */
export const LIFT_LOBBY = { x0: CORE.west.front + 1, x1: CORE.east.front - 1, y0: CORE.y0, y1: CORE_Y1 } as const;

/** Floor area the core takes, in tiles (walls included). */
export const coreAreaTiles = () => CORE_BLOCKS.reduce((n, b) => n + (b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1), 0);

/** Where you step out: in the lift lobby in front of the doors, the same on every floor. */
export const ARRIVAL = {
  lift: { x: Math.floor((LIFT_LOBBY.x0 + LIFT_LOBBY.x1) / 2), y: Math.floor((LIFT_LOBBY.y0 + LIFT_LOBBY.y1) / 2) },
  stairs: { x: coreBlock("stairwell-1")!.doorX, y: BACK.wall1 + 2 },
} as const;

/** Where a passenger steps out: right in front of the car that carried them, the same on every floor. */
export function carExit(carId: string): { x: number; y: number } {
  const b = coreBlock(carId);
  if (!b || b.kind !== "elevator") return { x: ARRIVAL.lift.x, y: ARRIVAL.lift.y };
  return { x: b.side === "n" ? b.doorX + 1 : b.doorX - 1, y: b.doorY };
}

/** Sprite names: the west bank doors face east, the east bank doors face west. */
export function coreSprite(b: CoreBlock): string {
  if (b.kind === "elevator") return b.side === "n" ? `elevator-e${b.id.slice(1)}` : `elevator-s${b.id.slice(1)}`;
  if (b.kind === "service_elevator") return "service-elevator";
  if (b.kind === "stairwell") return b.side === "n" ? "stairwell-west" : "stairwell-east";
  return `core-${b.kind}`;
}
