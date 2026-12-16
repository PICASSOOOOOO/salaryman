import type { FloorData, SimProp } from "../engine/types";
import { RADIO_TILE } from "./radio";
import { SHADOW_TOWER } from "./shadow-tower";

import { PLATE, makePlateRows } from "./tower-floors";

/**
 * The lobby is built on the same plate as every other floor, like a real building:
 * the lift core and stairs sit at the west end (stacked over the same spot on every floor),
 * the street entrance is at the east end, a long concourse runs between them, and the eight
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
  atm: { x: 6, y: HALL_TOP, sprite: "atm-lobby", interaction: "atm" },
  "vending-machine": { x: 9, y: HALL_TOP, sprite: "vending-lobby", interaction: "vending" },
  "lobby-payphone": { x: 14, y: HALL_BOTTOM, sprite: "payphone-lobby", interaction: "payphone" },
};

const CORE_POSITIONS: Record<string, Placement> = {
  E1: { x: 1, y: HALL_TOP + 4, sprite: "elevator-w-e1", interaction: "lift" },
  E2: { x: 1, y: HALL_TOP + 8, sprite: "elevator-w-e2", interaction: "lift" },
  E3: { x: 1, y: HALL_TOP + 12, sprite: "elevator-w-e3", interaction: "lift" },
  E4: { x: 1, y: HALL_TOP + 16, sprite: "elevator-w-e4", interaction: "lift" },
  "service-elevator": { x: 1, y: HALL_TOP + 24, sprite: "service-elevator", interaction: "lift" },
  "stairwell-1": { x: 1, y: HALL_TOP + 1, sprite: "stairwell-west", interaction: "stairs" },
  "stairwell-2": { x: WIDTH - 2, y: HALL_TOP + 1, sprite: "stairwell-east", interaction: "stairs" },
};

export const LOBBY_LAYOUT = { entranceY: ENTRANCE_Y, spawn: { x: WIDTH - 6, y: ENTRANCE_Y }, ...CORE_POSITIONS, ...FIXTURE_POSITIONS } as const;

const DECORATION_PROPS: SimProp[] = [
  { id: "dealer-kiosk-east", kind: "vehicle-dealer-kiosk", sprite: "vehicle-kiosk-east", x: 420, y: 60, solid: true },
  { id: "dealer-car-sedan", kind: "vehicle", sprite: "car-sedan", x: 372, y: 92, solid: true },
  { id: "dealer-car-coupe", kind: "vehicle", sprite: "car-coupe", x: 430, y: 92, solid: true },
  { id: "lobby-jobboard", kind: "jobboard", sprite: "jobboard-lobby", x: 40, y: HALL_TOP + 8, solid: true, interaction: "jobs" },
  { id: "lobby-radio", kind: "radio", sprite: "radio-lobby", x: RADIO_TILE.x, y: RADIO_TILE.y, solid: true, interaction: "radio" },
  ...[4, 117, 231, 345, 456].map((x): SimProp => ({ id: `plant-hall-${x}`, kind: "plant", sprite: "plant-west", x, y: HALL_BOTTOM, solid: true })),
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
  { id: "lobby-builder-1", displayName: "Lift Crew · Ode", npcRole: "builder" as const, sprite: "npc-builder", x: 6, y: HALL_TOP + 6, waypoints: [{ x: 6, y: HALL_TOP + 6 }, { x: 6, y: HALL_TOP + 10 }, { x: 8, y: HALL_TOP + 10 }, { x: 8, y: HALL_TOP + 6 }] },
  { id: "lobby-builder-2", displayName: "Lift Crew · Reyes", npcRole: "builder" as const, sprite: "npc-builder", x: 6, y: HALL_TOP + 14, waypoints: [{ x: 6, y: HALL_TOP + 14 }, { x: 8, y: HALL_TOP + 16 }, { x: 8, y: HALL_TOP + 20 }, { x: 6, y: HALL_TOP + 20 }] },
  { id: "lobby-engineer-1", displayName: "Systems · Ines", npcRole: "engineer" as const, sprite: "npc-engineer", x: 12, y: HALL_TOP + 3, waypoints: [{ x: 12, y: HALL_TOP + 3 }, { x: 12, y: HALL_TOP + 4 }] },
  { id: "lobby-engineer-2", displayName: "Systems · Tobias", npcRole: "engineer" as const, sprite: "npc-engineer", x: 16, y: HALL_TOP + 4, waypoints: [{ x: 16, y: HALL_TOP + 4 }, { x: 16, y: HALL_TOP + 3 }] },
] as const;
