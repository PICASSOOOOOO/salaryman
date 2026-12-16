/**
 * The building core: real rooms taking real floor tiles, stacked at the same spot on every floor.
 * Nothing is drawn that does not fit. The shafts, stairwells, restrooms, storage and the two
 * vertical utility risers (power and water, basement to roof) each own a block of the plate, so
 * the space left for suites is what remains.
 *
 * Two banks face each other across the lift lobby, which is the concourse running through the
 * middle of the floor: three elevators on the north side, three on the south side, with the
 * service lift, stairwells and the rest beside them. Blocks share their walls; a block's
 * "front" wall is the one on the lift lobby.
 */
export const CORE = {
  x0: 139,
  pitch: 8,
  north: { back: 145, front: 154 },
  south: { front: 181, back: 190 },
} as const;

export type CoreKind = "elevator" | "service_elevator" | "stairwell" | "restroom" | "storage" | "power_riser" | "water_riser";
export type CoreBlock = {
  id: string;
  kind: CoreKind;
  side: "n" | "s";
  slot: number;
  x0: number; x1: number; y0: number; y1: number;
  /** the tile on the front wall where its door, lift doors or stair entry sit */
  doorX: number; doorY: number;
  /** staff only: a keycard door, never a free tile */
  staffOnly: boolean;
};

const NORTH_SLOTS: Array<[string, CoreKind, boolean]> = [
  ["restroom-n", "restroom", false],
  ["storage-n", "storage", true],
  ["E1", "elevator", false],
  ["E2", "elevator", false],
  ["E3", "elevator", false],
  ["stairwell-1", "stairwell", false],
  ["power-riser", "power_riser", true],
];
const SOUTH_SLOTS: Array<[string, CoreKind, boolean]> = [
  ["service-elevator", "service_elevator", true],
  ["storage-s", "storage", true],
  ["E4", "elevator", false],
  ["E5", "elevator", false],
  ["E6", "elevator", false],
  ["stairwell-2", "stairwell", false],
  ["water-riser", "water_riser", true],
];

function build(side: "n" | "s"): CoreBlock[] {
  return (side === "n" ? NORTH_SLOTS : SOUTH_SLOTS).map(([id, kind, staffOnly], slot) => {
    const x0 = CORE.x0 + slot * CORE.pitch;
    const north = side === "n";
    return {
      id, kind, side, slot, staffOnly,
      x0, x1: x0 + CORE.pitch,
      y0: north ? CORE.north.back : CORE.south.front,
      y1: north ? CORE.north.front : CORE.south.back,
      doorX: x0 + CORE.pitch / 2,
      doorY: north ? CORE.north.front : CORE.south.front,
    };
  });
}

export const CORE_BLOCKS: readonly CoreBlock[] = [...build("n"), ...build("s")];
export const coreBlock = (id: string) => CORE_BLOCKS.find((b) => b.id === id);
export const CORE_X1 = CORE.x0 + 7 * CORE.pitch;
/** The lift lobby: the open concourse between the two banks. */
export const LIFT_LOBBY = { x0: CORE.x0, x1: CORE_X1, y0: CORE.north.front + 1, y1: CORE.south.front - 1 } as const;

/** Floor area the core takes, in tiles (walls included). */
export const coreAreaTiles = () => CORE_BLOCKS.reduce((n, b) => n + (b.x1 - b.x0 + 1) * (b.y1 - b.y0 + 1), 0);

/** Where you step out: in the lift lobby in front of the doors, the same on every floor. */
export const ARRIVAL = {
  lift: { x: Math.floor((CORE.x0 + CORE_X1) / 2), y: Math.floor((LIFT_LOBBY.y0 + LIFT_LOBBY.y1) / 2) },
  stairs: { x: coreBlock("stairwell-1")!.doorX, y: CORE.north.front + 2 },
} as const;

/** Sprite names: the north bank doors face south, the south bank doors face north. */
export function coreSprite(b: CoreBlock): string {
  if (b.kind === "elevator") return b.side === "n" ? `elevator-e${b.id.slice(1)}` : `elevator-s${b.id.slice(1)}`;
  if (b.kind === "service_elevator") return "service-elevator";
  if (b.kind === "stairwell") return b.side === "n" ? "stairwell-west" : "stairwell-east";
  return `core-${b.kind}`;
}
