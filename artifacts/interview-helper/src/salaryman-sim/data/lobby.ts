import { floorFurnishing } from "./furnishing";
import type { FloorData, SimProp } from "../engine/types";
import { RADIO_TILE } from "./radio";
import { SHADOW_TOWER } from "./shadow-tower";

import { PLATE, makePlateRows } from "./tower-floors";
import { CORE_BLOCKS, coreSprite, coreBlock } from "./core";

/**
 * The lobby is built on the same plate as every other floor, like a real building:
 * the building core (six lifts, stairs, restrooms, storage, risers) sits in the middle, stacked over the
 * same spot on every floor, the street entrance is at the east end, a long concourse runs through the core, and the eight
 * suites to the north and south are rooms off the concourse (the car showroom is one of them).
 */
const WIDTH = PLATE.width;
const HEIGHT = PLATE.height;
const HALL_TOP = PLATE.hallTop;
const HALL_BOTTOM = PLATE.hallBottom;
const ENTRANCE_Y = HALL_TOP + 20;

type Placement = { x: number; y: number; sprite: string; interaction?: SimProp["interaction"] };

const FIXTURE_POSITIONS: Record<string, Placement> = {
  reception: { x: 40, y: HALL_TOP + 21, sprite: "reception-desk", interaction: "dialogue" },
  "vehicle-dealership-kiosks": { x: 380, y: 60, sprite: "vehicle-kiosk-west" },
  atm: { x: 197, y: HALL_TOP, sprite: "atm-lobby", interaction: "atm" },
  "vending-machine": { x: 199, y: HALL_TOP, sprite: "vending-lobby", interaction: "vending" },
  "lobby-payphone": { x: 14, y: HALL_BOTTOM, sprite: "payphone-lobby", interaction: "payphone" },
};

const CORE_POSITIONS: Record<string, Placement> = Object.fromEntries(
  CORE_BLOCKS.filter((b) => b.kind === "elevator" || b.kind === "service_elevator" || b.kind === "stairwell").map((b) => [
    b.id,
    { x: b.doorX, y: b.doorY, sprite: coreSprite(b), interaction: b.kind === "stairwell" ? "stairs" : "lift" } as Placement,
  ]),
);
void coreBlock;

export const LOBBY_LAYOUT = { entranceY: ENTRANCE_Y, spawn: { x: WIDTH - 6, y: ENTRANCE_Y }, ...CORE_POSITIONS, ...FIXTURE_POSITIONS } as const;

const DECORATION_PROPS: SimProp[] = [
  ...floorFurnishing("01"),
  // the lounge by the street door: somewhere to wait, a security desk, a rug of light
  { id: "lobby-security-desk", kind: "desk", sprite: "desk-front", x: WIDTH - 16, y: ENTRANCE_Y - 9, solid: true },
  { id: "lobby-sofa-1", kind: "seating", sprite: "sofa-north", x: WIDTH - 30, y: HALL_TOP + 4, solid: true },
  { id: "lobby-sofa-2", kind: "seating", sprite: "sofa-south", x: WIDTH - 30, y: HALL_BOTTOM - 4, solid: true },
  { id: "lobby-exit-street", kind: "exit-sign", sprite: "exit-sign", x: WIDTH - 3, y: ENTRANCE_Y - 4, solid: false },
  { id: "dealer-kiosk-east", kind: "vehicle-dealer-kiosk", sprite: "vehicle-kiosk-east", x: 420, y: 60, solid: true },
  { id: "dealer-car-sedan", kind: "vehicle", sprite: "car-sedan", x: 372, y: 92, solid: true },
  { id: "dealer-car-coupe", kind: "vehicle", sprite: "car-coupe", x: 430, y: 92, solid: true },
  { id: "lobby-jobboard", kind: "jobboard", sprite: "jobboard-lobby", x: 40, y: HALL_TOP + 8, solid: true, interaction: "jobs" },
  { id: "lobby-radio", kind: "radio", sprite: "radio-lobby", x: RADIO_TILE.x, y: RADIO_TILE.y, solid: true, interaction: "radio" },
  ...[4, 117, 196, 264, 345, 456].map((x): SimProp => ({ id: `plant-hall-${x}`, kind: "plant", sprite: "plant-west", x, y: HALL_BOTTOM, solid: true })),
  ...[4, 456].map((x): SimProp => ({ id: `plant-top-${x}`, kind: "plant", sprite: "plant-west", x, y: HALL_TOP, solid: true })),
  { id: "pillar-west-north", kind: "pillar", sprite: "pillar-west-north", x: 150, y: HALL_TOP + 10, solid: true },
  { id: "pillar-east-north", kind: "pillar", sprite: "pillar-east-north", x: 310, y: HALL_TOP + 10, solid: true },
  { id: "pillar-west-south", kind: "pillar", sprite: "pillar-west-south", x: 150, y: HALL_BOTTOM - 10, solid: true },
  { id: "pillar-east-south", kind: "pillar", sprite: "pillar-east-south", x: 310, y: HALL_BOTTOM - 10, solid: true },
  { id: "seating-bench-west", kind: "seating", sprite: "bench-west", x: 190, y: HALL_TOP + 18, solid: true },
  { id: "seating-bench-east", kind: "seating", sprite: "bench-east", x: 260, y: HALL_TOP + 18, solid: true },
  { id: "seating-chair-south", kind: "seating", sprite: "chair-south", x: 290, y: HALL_BOTTOM - 3, solid: true },
  { id: "glass-panel-north", kind: "glass-panel", sprite: "glass-panel-west", x: WIDTH - 2, y: ENTRANCE_Y - 3, solid: true },
  { id: "glass-panel-south", kind: "glass-panel", sprite: "glass-panel-east", x: WIDTH - 2, y: ENTRANCE_Y + 4, solid: true },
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
      x: WIDTH - 2,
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
      x: WIDTH - 2,
      y: ENTRANCE_Y + 1,
      solid: true,
      interaction: "door",
      open: false,
      auto: true,
    },
  ];
}

function makeRows(): string[] {
  // the shared plate, with the street entrance cut into the east wall at the end of the concourse
  return makePlateRows().map((row, y) => (y === ENTRANCE_Y || y === ENTRANCE_Y + 1 ? `${row.slice(0, WIDTH - 1)}.` : row));
}

export const LOBBY_FLOOR_DATA: FloorData = {
  id: "floor-01",
  label: "01 · LOBBY",
  source: "Generated from Shadow Tower Floor 1 public fixtures and the shared Tower core, on the shared floor plate.",
  spawn: LOBBY_LAYOUT.spawn,
  rows: makeRows(),
  // the lobby benches and the chair: sit and rest
  restSeats: [{ x: 190, y: HALL_TOP + 18 }, { x: 260, y: HALL_TOP + 18 }, { x: 290, y: HALL_BOTTOM - 3 }],
  rooms: [{ id: "lobby", label: "01 · LOBBY", rect: [1, HALL_TOP, WIDTH - 2, HALL_BOTTOM - HALL_TOP + 1] }],
  props: makeProps(),
};

export const LOBBY_NPCS = [
  { id: "lobby-receptionist", displayName: "Mara Chen", npcRole: "receptionist" as const, sprite: "npc-receptionist-mara", x: 40, y: HALL_TOP + 19, waypoints: [{ x: 40, y: HALL_TOP + 19 }] },
  { id: "lobby-security-west", displayName: "Security · West", npcRole: "security" as const, sprite: "npc-security-west", x: 24, y: HALL_TOP + 3, waypoints: [{ x: 24, y: HALL_TOP + 3 }, { x: 24, y: HALL_BOTTOM - 3 }, { x: 60, y: HALL_BOTTOM - 3 }] },
  { id: "lobby-security-east", displayName: "Security · East", npcRole: "security" as const, sprite: "npc-security-east", x: WIDTH - 30, y: HALL_TOP + 3, waypoints: [{ x: WIDTH - 30, y: HALL_TOP + 3 }, { x: WIDTH - 30, y: HALL_BOTTOM - 3 }, { x: WIDTH - 60, y: HALL_BOTTOM - 3 }] },
  // Everyone in the lobby is here for a reason. The crew is building out Shadow Tower; nobody wanders without a job.
  { id: "lobby-builder-1", displayName: "Elevator Crew · Ode", npcRole: "builder" as const, sprite: "npc-builder", x: 212, y: HALL_TOP + 12, waypoints: [{ x: 212, y: HALL_TOP + 12 }, { x: 212, y: HALL_TOP + 16 }, { x: 222, y: HALL_TOP + 16 }, { x: 222, y: HALL_TOP + 12 }] },
  { id: "lobby-builder-2", displayName: "Elevator Crew · Reyes", npcRole: "builder" as const, sprite: "npc-builder", x: 240, y: HALL_TOP + 30, waypoints: [{ x: 240, y: HALL_TOP + 30 }, { x: 250, y: HALL_TOP + 30 }, { x: 250, y: HALL_TOP + 26 }, { x: 240, y: HALL_TOP + 26 }] },
  { id: "lobby-engineer-1", displayName: "Systems · Ines", npcRole: "engineer" as const, sprite: "npc-engineer", x: 194, y: HALL_TOP + 5, waypoints: [{ x: 194, y: HALL_TOP + 5 }, { x: 194, y: HALL_TOP + 6 }] },
  { id: "lobby-engineer-2", displayName: "Systems · Tobias", npcRole: "engineer" as const, sprite: "npc-engineer", x: 196, y: HALL_TOP + 7, waypoints: [{ x: 196, y: HALL_TOP + 7 }, { x: 196, y: HALL_TOP + 6 }] },
] as const;
