/**
 * SALARYMAN sim: core data shapes.
 *
 * Content (floors, tiles) lives in ../data/*.json. These types describe it and
 * the runtime world built from it. Nothing here touches the DOM, so the same
 * model can drive a canvas renderer, a headless test, a server, or a future
 * Godot port fed from the same JSON.
 */

export type Tone = "dim" | "mid" | "bright";

export type TileDef = {
  kind: string;
  solid: boolean;
  glyph: string;
  tone: Tone;
};

export type TileSet = Record<string, TileDef>;

export type RoomData = {
  id: string;
  label: string;
  /** [x, y, width, height] in tiles, interior only. */
  rect: [number, number, number, number];
  /** Matching room id in godot/office-client/floor_plan.json when it differs. */
  floorPlanRoom?: string;
};

export type FloorData = {
  id: string;
  label: string;
  source?: string;
  spawn: { x: number; y: number };
  /** One string per row; each character is a key into the tile set. */
  rows: string[];
  rooms: RoomData[];
};

/** What a chair is for: a desk chair means working, a table chair means a meeting. */
export type SeatKind = "desk" | "meeting";

export type Seat = { id: string; x: number; y: number; kind: SeatKind };

export type Floor = {
  id: string;
  label: string;
  width: number;
  height: number;
  /** Tile keys, row-major (index = y * width + x). */
  cells: string[];
  tiles: TileSet;
  rooms: RoomData[];
  spawn: { x: number; y: number };
  /** Seats keyed by "x,y". */
  seats: Map<string, Seat>;
};

export type Facing = "n" | "s" | "e" | "w";

export type Pose = "stand" | "sit";

export type Activity = "idle" | "walking" | "working" | "meeting";

export type Entity = {
  /** Stable id: the key the multiplayer layer will broadcast (player_move.id). */
  id: string;
  kind: "player";
  x: number;
  y: number;
  facing: Facing;
  pose: Pose;
  /** Seat id while sitting, else null. */
  seatId: string | null;
  activity: Activity;
  /** Seconds until the next tile step while a direction is held. */
  moveCooldown: number;
  /** True while a move intent was held on the previous tick (key-repeat edge). */
  wasMoving: boolean;
};

export type World = {
  floor: Floor;
  entities: Map<string, Entity>;
  tick: number;
};

/**
 * Input becomes intents. Intents are plain, serializable data so the same
 * stream can come from the keyboard, a replay, a bot, or the network.
 */
export type Intent =
  | { type: "move"; entityId: string; dx: -1 | 0 | 1; dy: -1 | 0 | 1 }
  | { type: "interact"; entityId: string };

/** Things that happened during a step, for sound/FX hooks and the network layer. */
export type SimEvent =
  | { type: "moved"; entityId: string; x: number; y: number }
  | { type: "bumped"; entityId: string }
  | { type: "sat"; entityId: string; seatId: string; seatKind: SeatKind }
  | { type: "stood"; entityId: string };

export type TowerBusinessType = "shop" | "service" | "office";

export type TowerSlotOwner =
  | { kind: "npc"; npcId: string }
  | { kind: "player"; userId: string }
  | { kind: "vacant" };

export type TowerInventoryItem = {
  id: string;
  name: string;
  priceFiat: number;
};

export type TowerBusiness = {
  id: string;
  slotId: string;
  name: string;
  ownerNpcId: string;
  type: TowerBusinessType;
  inventory: TowerInventoryItem[];
  widgetId?: string;
};

export type TowerUnitSlot = {
  id: string;
  floorId: string;
  size: { widthM: number; depthM: number };
  rentFiatPerDay: number;
  buyPriceFiat: number;
  owner: TowerSlotOwner;
  businessId?: string;
  hallwayAccess: { cellId: string; doorId: string };
};

export type TowerFloor = {
  id: string;
  label: string;
  slotIds: string[];
  playerStartSlotId?: string;
  publicFixtures?: TowerPublicFixture[];
};

export type TowerProgressionStep = {
  id: "organization" | "office";
  order: 1 | 2;
  actions: Array<"found" | "join" | "rent" | "buy">;
  priority: "foundation-and-management" | "workspace";
  prerequisiteStepId?: "organization";
};

export type TowerPublicWorkspace = {
  id: string;
  floorId: string;
  providerBusinessId: string;
  kind: "seat" | "terminal";
  capacity: number;
  access: "public";
  activities: ["sit", "work"];
  privacy: "low";
  furniturePlacementAllowed: false;
  rental: {
    requiresHourlyRental: true;
    billingUnit: "hour";
    priceFiatPerUnitPerHour: number;
    rateShownBeforeRental: true;
    countdownEnabled: true;
    autoReleaseAtExpiry: true;
  };
};

export type TowerPublicFixture = {
  id: string;
  kind: "counter";
  hallwayCellId: string;
  editable: false;
  ownable: false;
};

export type TowerCoreElement = {
  id: string;
  kind: "elevator" | "service_elevator" | "stairwell";
  editable: false;
  ownable: false;
};

export type TowerPublicCell = {
  id: string;
  kind: "hallway" | "wall";
  neighbors: string[];
  editable: false;
  ownable: false;
};

export type TowerPlanPurchaseSurface =
  | { id: "lobby-pablo-prime-counter"; kind: "counter"; floorId: "L"; fixtureId: "pablo-prime-counter" }
  | { id: "any-in-game-terminal"; kind: "terminal"; scope: "any" };

export type TowerPlanOffer = {
  planId: "PABLO PRIME" | "CALLL HOME";
  includesPlanIds: Array<"CALLL HOME">;
  purchaseSurfaces: TowerPlanPurchaseSurface[];
};

export type TowerPhoneEndpoint = {
  id: string;
  floorId: string;
  kind: "desk_phone" | "payphone";
  requiredPlanId: "CALLL HOME";
};

export type TowerFloorPlate = {
  hallwayEntryCellId: string;
  core: TowerCoreElement[];
  publicCells: TowerPublicCell[];
};

export type TowerBuildingData = {
  id: string;
  name: string;
  floorPlate: TowerFloorPlate;
  floors: TowerFloor[];
  slots: TowerUnitSlot[];
  businesses: TowerBusiness[];
  phoneEndpoints: TowerPhoneEndpoint[];
  planOffers: TowerPlanOffer[];
  progression: TowerProgressionStep[];
  publicWorkspaces: TowerPublicWorkspace[];
  officeOnlyPerks: {
    requiresOwnedOrRentedOffice: true;
    perks: Array<"private-desk-phone" | "private-calls" | "team-desks">;
  };
};
