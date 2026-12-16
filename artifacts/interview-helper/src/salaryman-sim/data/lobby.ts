import type { FloorData, SimProp } from "../engine/types";
import { RADIO_TILE } from "./radio";
import { SHADOW_TOWER } from "./shadow-tower";

const WIDTH = 40;
const HEIGHT = 28;

const FIXTURE_POSITIONS: Record<string, { x: number; y: number; sprite: string; interaction?: SimProp["interaction"] }> = {
  reception: { x: 20, y: 8, sprite: "reception-desk", interaction: "dialogue" },
  "vehicle-dealership-kiosks": { x: 7, y: 16, sprite: "vehicle-kiosk-west" },
  atm: { x: 5, y: 8, sprite: "atm-lobby", interaction: "atm" },
  "vending-machine": { x: 34, y: 8, sprite: "vending-lobby", interaction: "vending" },
  "lobby-payphone": { x: 5, y: 20, sprite: "payphone-lobby", interaction: "payphone" },
};

const CORE_POSITIONS: Record<string, { x: number; y: number; sprite: string; interaction?: SimProp["interaction"] }> = {
  E1: { x: 14, y: 1, sprite: "elevator-e1", interaction: "lift" },
  E2: { x: 16, y: 1, sprite: "elevator-e2", interaction: "lift" },
  E3: { x: 18, y: 1, sprite: "elevator-e3", interaction: "lift" },
  E4: { x: 20, y: 1, sprite: "elevator-e4", interaction: "lift" },
  "service-elevator": { x: 23, y: 1, sprite: "service-elevator", interaction: "lift" },
  "stairwell-1": { x: 11, y: 4, sprite: "stairwell-west", interaction: "stairs" },
  "stairwell-2": { x: 28, y: 4, sprite: "stairwell-east", interaction: "stairs" },
};

const DECORATION_PROPS: SimProp[] = [
  { id: "lobby-radio", kind: "radio", sprite: "radio-lobby", x: RADIO_TILE.x, y: RADIO_TILE.y, solid: true, interaction: "radio" },
  { id: "dealer-kiosk-east", kind: "vehicle-dealer-kiosk", sprite: "vehicle-kiosk-east", x: 32, y: 16, solid: true },
  { id: "dealer-car-sedan", kind: "vehicle", sprite: "car-sedan", x: 8, y: 20, solid: true },
  { id: "dealer-car-coupe", kind: "vehicle", sprite: "car-coupe", x: 31, y: 20, solid: true },
  { id: "plant-northwest", kind: "plant", sprite: "plant-northwest", x: 3, y: 3, solid: true },
  { id: "plant-northeast", kind: "plant", sprite: "plant-northeast", x: 36, y: 3, solid: true },
  { id: "plant-west", kind: "plant", sprite: "plant-west", x: 3, y: 14, solid: true },
  { id: "plant-east", kind: "plant", sprite: "plant-east", x: 36, y: 14, solid: true },
  { id: "plant-southwest", kind: "plant", sprite: "plant-southwest", x: 3, y: 24, solid: true },
  { id: "plant-southeast", kind: "plant", sprite: "plant-southeast", x: 36, y: 24, solid: true },
  { id: "pillar-west-north", kind: "pillar", sprite: "pillar-west-north", x: 10, y: 9, solid: true },
  { id: "pillar-east-north", kind: "pillar", sprite: "pillar-east-north", x: 29, y: 9, solid: true },
  { id: "pillar-west-south", kind: "pillar", sprite: "pillar-west-south", x: 10, y: 21, solid: true },
  { id: "pillar-east-south", kind: "pillar", sprite: "pillar-east-south", x: 29, y: 21, solid: true },
  { id: "seating-bench-west", kind: "seating", sprite: "bench-west", x: 13, y: 16, solid: true },
  { id: "seating-bench-east", kind: "seating", sprite: "bench-east", x: 26, y: 16, solid: true },
  { id: "seating-chair-south", kind: "seating", sprite: "chair-south", x: 25, y: 23, solid: true },
  { id: "glass-panel-west", kind: "glass-panel", sprite: "glass-panel-west", x: 17, y: 26, solid: true },
  { id: "glass-panel-east", kind: "glass-panel", sprite: "glass-panel-east", x: 22, y: 26, solid: true },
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
      x: 19,
      y: 26,
      solid: true,
      interaction: "door",
      open: false,
    },
    {
      id: "entrance-door-right",
      kind: "glass-door",
      sprite: "glass-door-right",
      x: 20,
      y: 26,
      solid: true,
      interaction: "door",
      open: false,
    },
  ];
}

function makeRows(): string[] {
  return Array.from({ length: HEIGHT }, (_, y) =>
    Array.from({ length: WIDTH }, (_, x) => {
      const isBoundary = x === 0 || x === WIDTH - 1 || y === 0 || y === HEIGHT - 1;
      if (!isBoundary) return ".";
      if (y === HEIGHT - 1 && (x === 19 || x === 20)) return ".";
      return "#";
    }).join(""),
  );
}

export const LOBBY_FLOOR_DATA: FloorData = {
  id: "floor-01",
  label: "01 · LOBBY",
  source: "Generated from Shadow Tower Floor 1 public fixtures and the shared Tower core.",
  spawn: { x: 20, y: 23 },
  rows: makeRows(),
  // the lobby benches and the chair: sit and rest
  restSeats: [{ x: 13, y: 16 }, { x: 26, y: 16 }, { x: 25, y: 23 }],
  rooms: [{ id: "lobby", label: "01 · LOBBY", rect: [1, 1, WIDTH - 2, HEIGHT - 2] }],
  props: makeProps(),
};

export const LOBBY_NPCS = [
  {
    id: "lobby-receptionist",
    displayName: "Mara Chen",
    npcRole: "receptionist" as const,
    sprite: "npc-receptionist-mara",
    x: 19,
    y: 10,
    waypoints: [{ x: 19, y: 10 }],
  },
  {
    id: "lobby-security-west",
    displayName: "Security · West",
    npcRole: "security" as const,
    sprite: "npc-security-west",
    x: 9,
    y: 6,
    waypoints: [{ x: 9, y: 6 }, { x: 9, y: 13 }, { x: 7, y: 13 }],
  },
  {
    id: "lobby-security-east",
    displayName: "Security · East",
    npcRole: "security" as const,
    sprite: "npc-security-east",
    x: 30,
    y: 6,
    waypoints: [{ x: 30, y: 6 }, { x: 30, y: 13 }, { x: 33, y: 13 }],
  },
  // Everyone in the lobby is here for a reason. The crew is building out Shadow Tower; nobody wanders without a job.
  {
    id: "lobby-builder-1",
    displayName: "Lift Crew · Ode",
    npcRole: "builder" as const,
    sprite: "npc-builder",
    x: 13,
    y: 3,
    waypoints: [{ x: 13, y: 3 }, { x: 15, y: 3 }, { x: 15, y: 5 }, { x: 13, y: 5 }],
  },
  {
    id: "lobby-builder-2",
    displayName: "Lift Crew · Reyes",
    npcRole: "builder" as const,
    sprite: "npc-builder",
    x: 21,
    y: 3,
    waypoints: [{ x: 21, y: 3 }, { x: 22, y: 5 }, { x: 24, y: 5 }, { x: 24, y: 3 }],
  },
  {
    id: "lobby-engineer-1",
    displayName: "Systems · Ines",
    npcRole: "engineer" as const,
    sprite: "npc-engineer",
    x: 33,
    y: 10,
    waypoints: [{ x: 33, y: 10 }, { x: 33, y: 11 }],
  },
  {
    id: "lobby-engineer-2",
    displayName: "Systems · Tobias",
    npcRole: "engineer" as const,
    sprite: "npc-engineer",
    x: 34,
    y: 11,
    waypoints: [{ x: 34, y: 11 }, { x: 34, y: 10 }],
  },
] as const;
