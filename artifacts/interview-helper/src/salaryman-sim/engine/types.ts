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
