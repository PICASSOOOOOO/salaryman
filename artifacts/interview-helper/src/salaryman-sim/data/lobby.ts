import { floorFurnishing } from "./furnishing";
import type { FloorData, SimProp } from "../engine/types";
import { RADIO_TILE } from "./radio";
import { SHADOW_TOWER } from "./shadow-tower";

import { PLATE, coreMachines, makePlateRows, wallFixtures } from "./tower-floors";
import { CORE_BLOCKS, coreSprite, coreBlock } from "./core";

/**
 * The lobby is built on the same plate as every other floor, like a real building: the street entrance is on the
 * south wall, six elevators sit dead center with a walkway around them, units line the west and east walls
 * (occupied ones toward the front), and the stairs, service elevators and restrooms sit behind a corridor at the back.
 */
const WIDTH = PLATE.width;
const HEIGHT = PLATE.height;
const MIDX = Math.floor(WIDTH / 2);
const ENTRANCE_Y = HEIGHT - 1;
/** The street entrance is grand: 24 tiles of glass doors, with plenty of room for the crowds in the building. */
const ENTRANCE_HALF = 12;
const WX = PLATE.walkX0 + 1;

type Placement = { x: number; y: number; sprite: string; interaction?: SimProp["interaction"] };

const FIXTURE_POSITIONS: Record<string, Placement> = {
  reception: { x: MIDX, y: HEIGHT - 32, sprite: "reception-desk", interaction: "dialogue" },
  "vehicle-dealership-kiosks": { x: 40, y: 285, sprite: "vehicle-kiosk-west" },
  atm: { x: WX, y: 60, sprite: "atm-lobby", interaction: "atm" },
  "vending-machine": { x: WX, y: 64, sprite: "vending-lobby", interaction: "vending" },
  "lobby-payphone": { x: WX, y: 86, sprite: "payphone-lobby", interaction: "payphone" },
};

const CORE_POSITIONS: Record<string, Placement> = Object.fromEntries(
  CORE_BLOCKS.filter((b) => b.kind === "elevator" || b.kind === "service_elevator" || b.kind === "stairwell").map((b) => [
    b.id,
    { x: b.doorX, y: b.doorY, sprite: coreSprite(b), interaction: b.kind === "stairwell" ? "stairs" : "lift" } as Placement,
  ]),
);
void coreBlock;

export const LOBBY_LAYOUT = { entranceY: ENTRANCE_Y, spawn: { x: MIDX, y: HEIGHT - 8 }, ...CORE_POSITIONS, ...FIXTURE_POSITIONS } as const;

const wall = wallFixtures("01", PLATE.lobbyEdges);

const DECORATION_PROPS: SimProp[] = [
  ...floorFurnishing("01"),
  ...wall.props,
  ...coreMachines("01"),
  // the street door: a security desk by it, plants either side
  { id: "lobby-security-desk", kind: "desk", sprite: "desk-front", x: MIDX + 12, y: HEIGHT - 12, solid: true },
  { id: "lobby-exit-street", kind: "exit-sign", sprite: "exit-sign", x: MIDX, y: HEIGHT - 3, solid: false },
  { id: "lobby-jobboard", kind: "jobboard", sprite: "jobboard-lobby", x: MIDX - 10, y: HEIGHT - 32, solid: true, interaction: "jobs" },
  { id: "lobby-radio", kind: "radio", sprite: "radio-lobby", x: RADIO_TILE.x, y: RADIO_TILE.y, solid: true, interaction: "radio" },
  ...[[88, 53], [245, 53], [88, HEIGHT - 4], [245, HEIGHT - 4], [MIDX - 10, HEIGHT - 3], [MIDX + 10, HEIGHT - 3]].map(([x, y]): SimProp => ({ id: `plant-hall-${x}-${y}`, kind: "plant", sprite: "plant-west", x, y, solid: true })),
  { id: "seating-bench-west", kind: "seating", sprite: "bench-west", x: 138, y: 167, solid: true },
  { id: "seating-bench-east", kind: "seating", sprite: "bench-east", x: 196, y: 167, solid: true },
];

function makeProps(): SimProp[] {
  const lobby = SHADOW_TOWER.floors.find((floor) => floor.id === "01");
  if (!lobby) throw new Error("Shadow Tower Floor 1 lobby data is missing");

  const fixtureProps = (lobby.publicFixtures ?? []).map((fixture): SimProp => {
    const placement = FIXTURE_POSITIONS[fixture.id];
    if (!placement) throw new Error(`No lobby placement exists for fixture ${fixture.id}`);
    return {
      id: fixture.id,
      kind: fixture.kind,
      sprite: placement.sprite,
      x: placement.x,
      y: placement.y,
      solid: true,
      ...(placement.interaction ? { interaction: placement.interaction } : {}),
    };
  });

  const coreProps = SHADOW_TOWER.floorPlate.core.map((element): SimProp => {
    const placement = CORE_POSITIONS[element.id];
    if (!placement) throw new Error(`No lobby placement exists for core element ${element.id}`);
    return {
      id: element.id,
      kind: element.kind,
      sprite: placement.sprite,
      x: placement.x,
      y: placement.y,
      solid: true,
      ...(placement.interaction ? { interaction: placement.interaction } : {}),
    };
  });

  return [
    ...fixtureProps,
    ...coreProps,
    ...DECORATION_PROPS,
    {
      id: "entrance-door-left",
      kind: "glass-door",
      sprite: "glass-door-left",
      x: MIDX - 1,
      y: ENTRANCE_Y,
      solid: true,
      interaction: "door",
      open: false,
      auto: true,
    },
    {
      id: "entrance-door-right",
      kind: "glass-door",
      sprite: "glass-door-right",
      x: MIDX,
      y: ENTRANCE_Y,
      solid: true,
      interaction: "door",
      open: false,
      auto: true,
    },
    // the rest of the grand entrance: ten more glass doors each side of the middle pair
    ...Array.from({ length: ENTRANCE_HALF - 1 }, (_, i): SimProp[] => [
      { id: `entrance-door-l${i + 1}`, kind: "glass-door", sprite: "glass-door-left", x: MIDX - 2 - i, y: ENTRANCE_Y, solid: true, interaction: "door", open: false, auto: true },
      { id: `entrance-door-r${i + 1}`, kind: "glass-door", sprite: "glass-door-right", x: MIDX + 1 + i, y: ENTRANCE_Y, solid: true, interaction: "door", open: false, auto: true },
    ]).flat(),
  ];
}

function makeRows(): string[] {
  // the shared plate, with the street entrance cut into the south wall
  return makePlateRows([], true).map((row, y) => (y === ENTRANCE_Y ? `${row.slice(0, MIDX - ENTRANCE_HALF)}${".".repeat(ENTRANCE_HALF * 2)}${row.slice(MIDX + ENTRANCE_HALF)}` : row));
}

export const LOBBY_FLOOR_DATA: FloorData = {
  id: "floor-01",
  label: "01 · LOBBY",
  source: "Generated from Shadow Tower Floor 1 public fixtures and the shared Tower core, on the shared floor plate.",
  spawn: LOBBY_LAYOUT.spawn,
  rows: makeRows(),
  // benches along the walls and by the core: sit and rest
  restSeats: [...wall.restSeats, { x: 138, y: 167 }, { x: 196, y: 167 }],
  rooms: [{ id: "lobby", label: "01 · LOBBY", rect: [PLATE.walkX0 + 1, PLATE.frontWall + 1, PLATE.walkX1 - PLATE.walkX0 - 1, HEIGHT - PLATE.frontWall - 2] }],
  props: makeProps(),
};

export const LOBBY_NPCS = [
  { id: "lobby-receptionist", displayName: "Mara Chen", npcRole: "receptionist" as const, sprite: "npc-receptionist-mara", x: MIDX, y: HEIGHT - 34, waypoints: [{ x: MIDX, y: HEIGHT - 34 }] },
  { id: "lobby-security-west", displayName: "Security · West", npcRole: "security" as const, sprite: "npc-security-west", x: MIDX - 14, y: HEIGHT - 14, waypoints: [{ x: MIDX - 14, y: HEIGHT - 14 }, { x: MIDX - 14, y: HEIGHT - 40 }] },
  { id: "lobby-security-east", displayName: "Security · East", npcRole: "security" as const, sprite: "npc-security-east", x: MIDX + 14, y: HEIGHT - 14, waypoints: [{ x: MIDX + 14, y: HEIGHT - 14 }, { x: MIDX + 14, y: HEIGHT - 40 }] },
  // Everyone in the lobby is here for a reason. The crew is building out Shadow Tower; nobody wanders without a job.
  { id: "lobby-builder-1", displayName: "Elevator Crew · Ode", npcRole: "builder" as const, sprite: "npc-builder", x: 154, y: 160, waypoints: [{ x: 154, y: 160 }, { x: 154, y: 168 }, { x: 161, y: 168 }, { x: 161, y: 160 }] },
  { id: "lobby-builder-2", displayName: "Elevator Crew · Reyes", npcRole: "builder" as const, sprite: "npc-builder", x: 174, y: 172, waypoints: [{ x: 174, y: 172 }, { x: 182, y: 172 }, { x: 182, y: 166 }, { x: 174, y: 166 }] },
  { id: "lobby-engineer-1", displayName: "Systems · Ines", npcRole: "engineer" as const, sprite: "npc-engineer", x: 141, y: 150, waypoints: [{ x: 141, y: 150 }, { x: 141, y: 152 }] },
  { id: "lobby-engineer-2", displayName: "Systems · Tobias", npcRole: "engineer" as const, sprite: "npc-engineer", x: 142, y: 156, waypoints: [{ x: 142, y: 156 }, { x: 142, y: 158 }] },
  // Easter egg: Toru Utsumi dances at his stops. Only spawned when his routine puts him in the lobby (data/toru.ts).
  { id: "lobby-toru", displayName: "Toru Utsumi", npcRole: "dancer" as const, sprite: "npc-dancer", x: MIDX - 20, y: 200, waypoints: [{ x: MIDX - 20, y: 200 }, { x: MIDX + 20, y: 205 }, { x: MIDX + 10, y: 230 }, { x: MIDX - 25, y: 235 }] },
] as const;
