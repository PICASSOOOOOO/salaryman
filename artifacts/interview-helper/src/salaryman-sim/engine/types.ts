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
  /** Physical props are also collision bodies and optional interaction targets. */
  props?: SimProp[];
  /** Places to sit and rest (benches, sofas): sitting where no work is done counts as resting. */
  restSeats?: Array<{ x: number; y: number }>;
};

/** What a chair is for: a desk chair means working, a table chair means a meeting. */
export type SeatKind = "desk" | "meeting" | "rest";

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
  props: SimProp[];
};

export type Facing = "n" | "s" | "e" | "w";
export type PlayerCharacter = "boy" | "girl";
export type NpcRole = "receptionist" | "security" | "visitor" | "builder" | "engineer" | "dancer" | "collector";
export type InteractionKind = "dialogue" | "lift" | "atm" | "vending" | "payphone" | "door" | "sleep" | "stairs" | "radio" | "jobs" | "directory" | "cooler" | "forrent" | "toilet" | "pickup" | "medicine" | "iv" | "street" | "trash" | "repair" | "plumb" | "paint" | "haul" | "liftfix" | "airfix" | "fusefix" | "bay" | "dockboard" | "terminal" | "arcade" | "pool" | "chess" | "ride" | "douse" | "riser" | "safe" | "vault" | "quest" | "climb" | "stash";

export type SimProp = {
  id: string;
  kind: string;
  sprite: string;
  x: number;
  y: number;
  solid: boolean;
  interaction?: InteractionKind;
  open?: boolean;
  /** Opens by itself when someone allowed walks up, and closes behind them. */
  auto?: boolean;
  /** A locked door needs a passcode, a keycard or a fingerprint (you must be that person). */
  lock?: { method: "passcode" | "keycard" | "fingerprint" | "face"; key: string; /** the room behind the door: anyone inside can always walk out (a lock keeps people out, never in) */ exitRect?: { x0: number; y0: number; x1: number; y1: number } };
  /** Cash lying on the floor (dropped by someone who was killed). */
  fiat?: number;
  /** A door plate: the room behind this door (EXECUTIVE, CONFERENCE...), shown when you walk up */
  plate?: string;
  /** turned by hand to face this way (ARRANGE); without it the sprite's own direction holds */
  face?: "n" | "s" | "e" | "w";
  /** a door whose room is fogged to anyone outside it (privacy) */
  priv?: boolean;
};

export type Pose = "stand" | "sit";

export type Activity = "idle" | "walking" | "working" | "meeting" | "resting";

export type Entity = {
  /** Credentials this person holds: `pass:<code>`, `card:<id>`. A fingerprint is the person themselves. */
  keys?: string[];
  /** Stable id: the key the multiplayer layer will broadcast (player_move.id). */
  id: string;
  kind: "player" | "npc";
  x: number;
  y: number;
  facing: Facing;
  pose: Pose;
  /** a builder kneeling at a crate until this time (ms) */
  workUntil?: number;
  /** Seat id while sitting, else null. */
  seatId: string | null;
  activity: Activity;
  /** Seconds until the next tile step while a direction is held. */
  moveCooldown: number;
  /** True while a move intent was held on the previous tick (key-repeat edge). */
  wasMoving: boolean;
  /** The last step's direction, for braking from a run and for vaulting. */
  lastDir?: { dx: number; dy: number };
  /** Rolling: a quick tuck along the ground (counts down in ticks). */
  rollTicks?: number;
  /** True while the last move was a run: faster steps, and it costs stamina twice as fast. */
  running: boolean;
  /** True while the last move was a sneak: slow, quiet steps (stealth). */
  sneaking: boolean;
  /** Ticks left in a hop (0 = on the ground). Purely a pose for now. */
  jumpTicks: number;
  /** Down on one knee (bend to pick up, hide, pray). Any step stands the entity up. */
  kneeling: boolean;
  /** Ticks left in a knock animation (0 = not knocking). */
  knockTicks: number;
  /** Ticks left in the fighting stance (0 = relaxed). Set by a right click; fists stay up a few seconds. */
  fightTicks?: number;
  /** Body armor and a sidearm (security always has both). */
  armored?: boolean;
  /** Something that can kill is in their hand: armed security answers with a gun. */
  armed?: boolean;
  /** The gun is out, whoever they are after. */
  gunsOut?: boolean;
  /** Ticks left of taking aim before the shot; the red line is the tell. */
  aimTicks?: number;
  /** The last shot fired: when, and where it went. */
  shot?: { tick: number; x: number; y: number };
  /** Ticks before anyone else may start a swing at this person. */
  crowdTicks?: number;
  /** Ticks left in the current punch. */
  punchTicks?: number;
  /** Combat (engine/combat.ts): hit points in quarter hearts (NPCs; the player's are their stamina). */
  hp?: number;
  /** Combo: which hit of a chain this is (1-3) and when the last one landed (tick). */
  comboStep?: number;
  lastStrikeTick?: number;
  /** Sidestep: ticks of a dodge in progress (blows miss). */
  dodgeTicks?: number;
  /** Staggered: can't swing until this runs out. */
  staggerTicks?: number;
  /** An NPC's wind-up before a swing lands (the tell you can read and answer). */
  windupTicks?: number;
  /** Hits taken while down; enough of them kill (realistic fights). */
  downHits?: number;
  dead?: boolean;
  attackCooldown?: number;
  /** Holding a guard: blows land at a quarter strength. */
  guardTicks?: number;
  /** Ticks of flinching after a blow. */
  hurtTicks?: number;
  /** Ticks left lying on the floor after being knocked down. */
  downTicks?: number;
  /** Who this NPC is fighting. */
  hostileTo?: string;
  /** Fights are staged encounters (user, Dec 17): the first time someone turns on the player they square up and talk first. */
  standoffDone?: boolean;
  /** Breath spent fighting, 0 fresh to 1 spent (NPCs; the player spends hearts). */
  wind?: number;
  breatherTicks?: number;
  pendingStandoff?: boolean;
  /** Walking away to leave the floor (then removed). */
  leaving?: boolean;
  character?: PlayerCharacter;
  npcRole?: NpcRole;
  displayName?: string;
  /** NPC step time multiplier (1 = the player's walk). Older and more tired people are higher. */
  pace?: number;
  /** The tile where this person last stopped mid-walk for a moment, so they do not stop there again at once. */
  glancedAt?: string;
  /** Ticks an NPC has tried to move without getting anywhere (a shut door, someone in the way). */
  stuckTicks?: number;
  stuckAt?: { x: number; y: number };
  /** Ticks an NPC still lingers at a waypoint before walking on. */
  pauseTicks?: number;
  /** Sits on a free seat next to each stop while lingering (lounges, breaks). */
  restsAtStops?: boolean;
  /** Where a resting NPC stood before sitting (they step back there to leave). */
  standAt?: { x: number; y: number };
  /** Leaves the floor (removed) on reaching the last stop: going home, off shift, back down to B1. */
  leaveAtEnd?: boolean;
  /** Tower life: the plan this person is walking (data/tower-life.ts), to notice when it changes. */
  lifeSig?: string;
  /** Failed path searches in a row (backs off, then skips the stop). */
  pathFails?: number;
  /** A keeper at a counter gap: tower crew may pass through them. */
  yields?: boolean;
  /** Dancing to a nearby radio (user, Dec 17: "NPCs like music too"): a dance id, or none. */
  groove?: string;
  /** Late in a long shift: walks tired and now and then stops to stretch (AUTOPILOT 5). */
  weary?: boolean;
  /** Until when (ms) a weary worker stands stretching or rubbing their neck. */
  stretchUntil?: number;
  stretchKind?: "stretch" | "neck";
  /** riding: the look of what they ride (data/vehicles.ts), e.g. the B1 crews' cargo trucks */
  ride?: string;
  /** A pet (data/pets.ts): the renderer draws this animal instead of a person. */
  petKind?: string;
  /** A resident's spot beside their bed (where they go to sleep). */
  bedSide?: { x: number; y: number };
  npcWaypoints?: Array<{ x: number; y: number }>;
  npcWaypointIndex?: number;
  npcPath?: Array<{ x: number; y: number }>;
};

export type World = {
  floor: Floor;
  entities: Map<string, Entity>;
  /** Runtime copy; opening a door changes collision only for this world. */
  props: Map<string, SimProp>;
  tick: number;
};

/**
 * Input becomes intents. Intents are plain, serializable data so the same
 * stream can come from the keyboard, a replay, a bot, or the network.
 */
export type Intent =
  | { type: "move"; entityId: string; dx: -1 | 0 | 1; dy: -1 | 0 | 1; run?: boolean; sneak?: boolean; strafe?: boolean }
  | { type: "interact"; entityId: string }
  | { type: "jump"; entityId: string }
  | { type: "kneel"; entityId: string }
  | { type: "knock"; entityId: string };

/** Things that happened during a step, for sound/FX hooks and the network layer. */
export type SimEvent =
  | { type: "moved"; entityId: string; x: number; y: number }
  | { type: "bumped"; entityId: string }
  | { type: "sat"; entityId: string; seatId: string; seatKind: SeatKind }
  | { type: "stood"; entityId: string }
  | { type: "interacted"; entityId: string; targetId: string; targetKind: "prop" | "npc" }
  | { type: "door-toggled"; propId: string; open: boolean }
  | { type: "door-denied"; propId: string; entityId: string; method: "passcode" | "keycard" | "fingerprint" | "face" }
  | { type: "knocked"; entityId: string; target: "door" | "npc" | "none"; targetId?: string }
  | { type: "braked"; entityId: string }
  | { type: "vaulted"; entityId: string }
  | { type: "rolled"; entityId: string };

export type TowerBusinessType = "shop" | "service" | "office";
export type TowerFloorId = `${number}`;
export type TowerBasementId = "B1" | "B2" | "B3" | "B4" | "B5" | "B6";

export type TowerSlotOwner =
  | { kind: "npc"; npcId: string }
  | { kind: "player"; userId: string }
  | { kind: "vacant" };

export type TowerBusiness = {
  id: string;
  slotId: string;
  name: string;
  ownerNpcId: string;
  type: TowerBusinessType;
};

export type TowerUnitSlot = {
  id: string;
  floorId: TowerFloorId;
  unitNumber: number;
  sizeSqM: number;
  rentFiatPerDay: number;
  buyPriceFiat: number;
  owner: TowerSlotOwner;
  businessId?: string;
  hallwayAccess: { cellId: string; doorId: string };
};

export type TowerPublicFixture = {
  id: string;
  kind: "reception" | "vehicle-dealership-kiosks" | "atm" | "vending-machine" | "payphone";
  placement: "lobby" | "hallway";
  hallwayCellId: string;
  editable: false;
  ownable: false;
};

export type TowerFloor = {
  id: TowerFloorId;
  label: string;
  slotIds: string[];
  publicFixtures?: TowerPublicFixture[];
};

export type TowerBasement = {
  id: TowerBasementId;
  departments: string[];
  facilities: string[];
  details: string[];
  publicRetail: false;
  serviceElevatorRequiresBuildingStaff: true;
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

export type TowerFloorPlate = {
  footprintM: { width: number; depth: number };
  wallServiceCavityM: number;
  hallwayEntryCellId: string;
  core: TowerCoreElement[];
  publicCells: TowerPublicCell[];
};

export type TowerPlanPurchaseSurface =
  | { id: "lobby-reception"; kind: "reception"; floorId: "01"; fixtureId: "reception" }
  | { id: "any-in-game-terminal"; kind: "terminal"; scope: "any" };

export type TowerPlanOffer = {
  planId: "PABLO PRIME" | "CALLL HOME";
  includesPlanIds: Array<"CALLL HOME">;
  purchaseSurfaces: TowerPlanPurchaseSurface[];
};

export type TowerPhoneEndpoint = {
  id: string;
  floorId: "01";
  kind: "payphone";
  requiredPlanId: "CALLL HOME";
};

export type TowerPublicWorkspace = {
  id: string;
  floorId: "06";
  businessId: string;
  kind: "public-workspace" | "study-hall";
  seatCount: number;
  access: "public";
  privacy: "low";
  furniturePlacementAllowed: false;
  rental: {
    unit: "seat";
    billingUnit: "hour";
    priceFiatPerSeatPerHour: number;
    rateShownBeforeRental: true;
    countdownEnabled: true;
    autoReleaseAtExpiry: true;
  };
};

export type TowerGrowthPolicy = {
  trigger: "all-slots-on-current-top-floor-occupied";
  action: "open-next-floor";
  firstNextFloorNumber: 8;
  slotsPerNewFloor: 8;
  reuseSharedFloorPlate: true;
  newBusinessNamesMustBeUnique: true;
};

export type TowerBuildingData = {
  id: "shadow-tower";
  name: "Shadow Tower";
  floorPlate: TowerFloorPlate;
  floors: TowerFloor[];
  basements: TowerBasement[];
  growthPolicy: TowerGrowthPolicy;
  slots: TowerUnitSlot[];
  businesses: TowerBusiness[];
  phoneEndpoints: TowerPhoneEndpoint[];
  planOffers: TowerPlanOffer[];
  publicWorkspaces: TowerPublicWorkspace[];
};
