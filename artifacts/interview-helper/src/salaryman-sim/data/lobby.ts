import { floorFurnishing } from "./furnishing";
import { OLD_SIZE, X, Y } from "./plate-cuts";
import type { FloorData, SimProp } from "../engine/types";
import { SHADOW_TOWER } from "./shadow-tower";

import { CLINIC_SPAWN, inward, DOOR_HALF, doorHalf, nameSign, shopFit, shopFitProps, LOBBY_SHOPS, PLATE, coreMachines, makePlateRows, suiteDoors, suitesFor, unitGeom, wallFixtures } from "./tower-floors";
import type { TowerFloorNpc } from "./tower-floors";
import { CORE_BLOCKS, coreSprite, coreBlock } from "./core";

/**
 * The lobby is built on the same plate as every other floor, like a real building: the street entrance is on the
 * south wall, six elevators sit dead center with a walkway around them, units line the west and east walls
 * (occupied ones toward the front), and the stairs, service elevators and restrooms sit behind a corridor at the back.
 */
const WIDTH = PLATE.width;
const HEIGHT = PLATE.height;
const MIDX = Math.floor(WIDTH / 2);
const ENTRANCE_Y = Y(OLD_SIZE - 1);
/** The street entrance is grand: 24 tiles of glass doors, with plenty of room for the crowds in the building. */
const ENTRANCE_HALF = 9;
const WX = X(100); // clear of the staggered fronts and the machine bays

type Placement = { x: number; y: number; sprite: string; interaction?: SimProp["interaction"] };

const FIXTURE_POSITIONS: Record<string, Placement> = {
  reception: { x: MIDX, y: Y(OLD_SIZE - 22), sprite: "reception-desk", interaction: "dialogue" },
  "vehicle-dealership-kiosks": { x: X(28), y: Y(196), sprite: "vehicle-kiosk-west" },
  atm: { x: WX, y: Y(41), sprite: "atm-lobby", interaction: "atm" },
  "vending-machine": { x: WX, y: Y(44), sprite: "vending-lobby", interaction: "vending" },
  "lobby-payphone": { x: WX, y: Y(59), sprite: "payphone-lobby", interaction: "payphone" },
};

const CORE_POSITIONS: Record<string, Placement> = Object.fromEntries(
  CORE_BLOCKS.filter((b) => b.kind === "elevator" || b.kind === "service_elevator" || b.kind === "stairwell").map((b) => [
    b.id,
    { x: b.doorX, y: b.doorY, sprite: coreSprite(b), interaction: b.kind === "stairwell" ? "stairs" : "lift" } as Placement,
  ]),
);
void coreBlock;

export const LOBBY_LAYOUT = { entranceY: ENTRANCE_Y, spawn: { x: MIDX, y: Y(OLD_SIZE - 8) }, ...CORE_POSITIONS, ...FIXTURE_POSITIONS } as const;

const wall = wallFixtures("01", PLATE.lobbyEdges);

/** Shopfronts: a sign either side of every door ("for rent" on the empty units) and a keeper behind each counter. */
const LOBBY_SIGNS: SimProp[] = Array.from({ length: suitesFor(PLATE.lobbyEdges) }, (_, i) => {
  const u = unitGeom(i, PLATE.lobbyEdges);
  const shop = LOBBY_SHOPS.find((l) => l.index === i);
  const side = u.west ? "n" : "s";
  const hz = u.face === "n" || u.face === "s";
  return [
    ...[-(doorHalf(u) + 1), doorHalf(u) + 1].map((dy): SimProp => ({ id: `lobby-sign-${i}-${dy}`, kind: "shopsign", sprite: `shopsign-${shop ? shop.type : "vacant"}-${side}`, x: hz ? u.doorX + dy : u.doorX, y: hz ? u.doorY : u.doorY + dy, solid: true, ...(shop ? {} : { interaction: "forrent" as const }) })),
    ...suiteDoors(`01-${String(i + 1).padStart(2, "0")}`, u.doorX, u.doorY, !shop, hz, doorHalf(u), { x0: u.x0, y0: u.y0, x1: u.x1, y1: u.y1 }),
    ...(shop ? [nameSign(u, `01-${String(i + 1).padStart(2, "0")}`, shop.type, shop.name), ...shopFitProps(u, shop.id, shop.name)] : []),
    // the clinic's recovery bed, at the back of the clinic: you wake here after passing out
    // the Hostel's free-trial beds, and your briefcase waiting beside the first one (public side of its STAFF ONLY wall)
    ...(shop?.name === "Hostel" ? [-6, 6].flatMap((dy): SimProp[] => [
      { id: `bed-01-hostel-${dy}`, kind: "bed", sprite: "bed-hostel", x: u.doorX + inward(u)[0] * 5, y: u.doorY + dy + inward(u)[1] * 5, solid: true, interaction: "sleep" },
      ...(dy < 0 ? [{ id: "briefcase-01-hostel", kind: "item", sprite: "briefcase-floor", x: u.doorX + inward(u)[0] * 3, y: u.doorY + dy + inward(u)[1] * 3, solid: true, interaction: "pickup" } as SimProp] : []),
    ]) : []),
  ];
}).flat();

const DECORATION_PROPS: SimProp[] = [
  ...floorFurnishing("01"),
  ...LOBBY_SIGNS,
  ...wall.props,
  ...coreMachines("01"),
  // the street door: a security desk by it, plants either side
  { id: "lobby-security-desk", kind: "desk", sprite: "desk-front", x: MIDX + 9, y: Y(OLD_SIZE - 9), solid: true },
  { id: "lobby-exit-street", kind: "exit-sign", sprite: "exit-sign", x: MIDX, y: Y(OLD_SIZE - 3), solid: false, interaction: "street" },
  // a second directory right inside the street doors, so visitors find their floor before the elevators
  { id: "lobby-directory-front", kind: "directory", sprite: "directory-board", x: MIDX + 11, y: Y(OLD_SIZE - 16), solid: true, interaction: "directory" },
  { id: "lobby-jobboard", kind: "jobboard", sprite: "jobboard-lobby", x: MIDX - 8, y: Y(OLD_SIZE - 22), solid: true, interaction: "jobs" },
  ...[[MIDX - 9, Y(OLD_SIZE - 3)], [MIDX + 9, Y(OLD_SIZE - 3)]].map(([x, y]): SimProp => ({ id: `plant-hall-${x}-${y}`, kind: "plant", sprite: "plant-west", x, y, solid: true })),
  { id: "seating-bench-west", kind: "seating", sprite: "bench-west", x: X(94), y: Y(115), solid: true },
  { id: "seating-bench-east", kind: "seating", sprite: "bench-east", x: X(136), y: Y(115), solid: true },
];

export const LOBBY_SHOP_NPCS: TowerFloorNpc[] = LOBBY_SHOPS.map((l) => {
  const u = unitGeom(l.index, PLATE.lobbyEdges);
  const [kx, ky] = shopFit(u, l.name).keeper;
  return { id: `shop:${l.id}`, displayName: l.name, x: kx, y: ky, businessId: l.id, type: l.type, name: l.name };
});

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
  restSeats: [...wall.restSeats, { x: X(94), y: Y(115) }, { x: X(136), y: Y(115) }, ...floorFurnishing("01").filter((p) => p.kind === "seating").map((p) => ({ x: p.x, y: p.y }))],
  rooms: [{ id: "lobby", label: "01 · LOBBY", rect: [PLATE.walkX0 + 1, PLATE.frontWall + 1, PLATE.walkX1 - PLATE.walkX0 - 1, HEIGHT - PLATE.frontWall - 2] }],
  props: makeProps(),
};

export const LOBBY_NPCS = [
  { id: "lobby-receptionist", displayName: "Mara Chen", npcRole: "receptionist" as const, sprite: "npc-receptionist-mara", x: MIDX, y: Y(OLD_SIZE - 24), waypoints: [{ x: MIDX, y: Y(OLD_SIZE - 24) }] },
  { id: "lobby-security-west", displayName: "Security · West", npcRole: "security" as const, sprite: "npc-security-west", x: MIDX - 10, y: Y(OLD_SIZE - 10), waypoints: [{ x: MIDX - 10, y: Y(OLD_SIZE - 10) }, { x: MIDX - 10, y: Y(OLD_SIZE - 28) }] },
  { id: "lobby-security-east", displayName: "Security · East", npcRole: "security" as const, sprite: "npc-security-east", x: MIDX + 10, y: Y(OLD_SIZE - 10), waypoints: [{ x: MIDX + 10, y: Y(OLD_SIZE - 10) }, { x: MIDX + 10, y: Y(OLD_SIZE - 28) }] },
  // Everyone in the lobby is here for a reason. The crew is building out Shadow Tower; nobody wanders without a job.
  { id: "lobby-builder-1", displayName: "Elevator Crew · Ode", npcRole: "builder" as const, sprite: "npc-builder", x: X(110), y: Y(108), waypoints: [{ x: X(110), y: Y(108) }, { x: X(110), y: Y(120) }, { x: X(119), y: Y(120) }, { x: X(119), y: Y(108) }] },
  { id: "lobby-builder-2", displayName: "Elevator Crew · Reyes", npcRole: "builder" as const, sprite: "npc-builder", x: X(112), y: Y(124), waypoints: [{ x: X(112), y: Y(124) }, { x: X(119), y: Y(124) }, { x: X(119), y: Y(127) }, { x: X(112), y: Y(127) }] },
  { id: "lobby-engineer-1", displayName: "Systems · Ines", npcRole: "engineer" as const, sprite: "npc-engineer", x: X(114), y: Y(121), waypoints: [{ x: X(114), y: Y(121) }] }, // works at the panel; no pacing
  { id: "lobby-engineer-2", displayName: "Systems · Tobias", npcRole: "engineer" as const, sprite: "npc-engineer", x: X(115), y: Y(126), waypoints: [{ x: X(115), y: Y(126) }] },
  // Easter egg: Toru Utsumi dances at his stops. Only spawned when his routine puts him in the lobby (data/toru.ts).
  { id: "lobby-toru", displayName: "Toru Utsumi", npcRole: "dancer" as const, sprite: "npc-dancer", x: MIDX - 13, y: Y(138), waypoints: [{ x: MIDX - 13, y: Y(138) }, { x: MIDX + 13, y: Y(141) }, { x: MIDX + 8, y: Y(159) }, { x: MIDX - 17, y: Y(161) }] },
] as const;
