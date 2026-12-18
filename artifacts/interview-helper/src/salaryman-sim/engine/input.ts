import type { Intent } from "./types";

/**
 * Keyboard, gamepad and touch → intents. Keeps held keys, an analog stick
 * (joystick or gamepad) and one-shot presses; each sim tick drains them into
 * plain Intent objects. No DOM here: the widget forwards KeyboardEvent.code
 * values and stick readings.
 *
 * Controls: WASD/arrows move, Q/E turn the view, F (or Enter) uses.
 * Hold Shift (or push the stick to its edge) to run, hold C to sneak, Ctrl (or X) to kneel. Space is reserved for jump (not built yet).
 */
const UP = new Set(["KeyW", "ArrowUp"]);
const DOWN = new Set(["KeyS", "ArrowDown"]);
const LEFT = new Set(["KeyA", "ArrowLeft"]);
const RIGHT = new Set(["KeyD", "ArrowRight"]);
const INTERACT = new Set(["KeyF", "Enter"]);
const TURN_LEFT = new Set(["KeyQ"]);
const TURN_RIGHT = new Set(["KeyE"]);
/** A tap turns the view a quarter of a quarter turn (22.5 degrees); each key repeat while held adds a little more. */
export const TURN_TAP = 0.25;
export const TURN_HOLD = 0.06;
const JUMP = new Set(["Space"]);
const RUN = new Set(["ShiftLeft", "ShiftRight"]);
const SNEAK = new Set(["KeyC"]);
const KNEEL = new Set(["KeyX", "ControlLeft", "ControlRight"]);
const KNOCK = new Set(["KeyK"]);
/** Hold Z to strafe: you keep facing the way you face while you move (user, Dec 18). */
const STRAFE = new Set(["KeyZ"]);

export function isSimKey(code: string): boolean {
  return (
    UP.has(code) || DOWN.has(code) || LEFT.has(code) || RIGHT.has(code) ||
    INTERACT.has(code) || TURN_LEFT.has(code) || TURN_RIGHT.has(code) || JUMP.has(code) || RUN.has(code) || SNEAK.has(code) || KNEEL.has(code) || KNOCK.has(code) || STRAFE.has(code)
  );
}

/** Rotate a screen-space step into world space for the current view (quarter turns, clockwise). */
export function rotateStep(dx: number, dy: number, quarter: number): { dx: number; dy: number } {
  // the view can sit between quarter turns now; steps follow the nearest one so the arrows stay screen-relative
  const q = ((Math.round(quarter) % 4) + 4) % 4;
  if (q === 1) return { dx: -dy, dy: dx };
  if (q === 2) return { dx: -dx, dy: -dy };
  if (q === 3) return { dx: dy, dy: -dx };
  return { dx, dy };
}

const DEADZONE = 0.42;
const RUN_STICK = 0.97;
const sign = (v: number): -1 | 0 | 1 => (v < -DEADZONE ? -1 : v > DEADZONE ? 1 : 0);

export class InputState {
  private held = new Set<string>();
  private interactQueued = false;
  private turnQueued = 0;
  private stick = { x: 0, y: 0 };
  private runHeld = false;
  private strafeHeld = false;
  private sneakHeld = false;
  /** Phone: the sneak button stays on until tapped again. */
  private sneakLatched = false;
  private jumpQueued = false;
  private kneelQueued = false;
  private knockQueued = false;

  keyDown(code: string, repeat = false): void {
    if (INTERACT.has(code)) {
      if (!repeat) this.interactQueued = true;
      return;
    }
    if (TURN_LEFT.has(code) || TURN_RIGHT.has(code)) {
      // partial turns (user, Dec 17: "camera turning should not be full swings, just partial, lightly, based on
      // pressing"): a tap turns 22.5 degrees, and holding the key keeps easing round a little at a time
      this.turnQueued += (TURN_LEFT.has(code) ? -1 : 1) * (repeat ? TURN_HOLD : TURN_TAP);
      return;
    }
    if (RUN.has(code)) { this.runHeld = true; return; }
    if (STRAFE.has(code)) { this.strafeHeld = true; return; }
    if (SNEAK.has(code)) { this.sneakHeld = true; return; }
    if (KNOCK.has(code)) { if (!repeat) this.knockQueued = true; return; }
    if (KNEEL.has(code)) { if (!repeat) this.kneelQueued = true; return; }
    if (JUMP.has(code)) { if (!repeat) this.jumpQueued = true; return; }
    this.held.add(code);
  }

  keyUp(code: string): void {
    if (RUN.has(code)) this.runHeld = false;
    if (STRAFE.has(code)) this.strafeHeld = false;
    if (SNEAK.has(code)) this.sneakHeld = false;
    this.held.delete(code);
  }

  /** Analog stick from the touch joystick or a gamepad, each axis -1..1 (y down). */
  setStick(x: number, y: number): void {
    this.stick = { x, y };
  }

  pressInteract(): void {
    this.interactQueued = true;
  }

  pressKnock(): void {
    this.knockQueued = true;
  }

  /** Toggle phone sneak. Returns the new state. */
  toggleSneak(): boolean {
    this.sneakLatched = !this.sneakLatched;
    return this.sneakLatched;
  }

  pressKneel(): void {
    this.kneelQueued = true;
  }

  pressJump(): void {
    this.jumpQueued = true;
  }

  pressTurn(direction: -1 | 1): void {
    this.turnQueued += direction * TURN_TAP;
  }

  /** Quarter turns requested since the last call (negative = left). */
  takeTurns(): number {
    const t = this.turnQueued;
    this.turnQueued = 0;
    return t;
  }

  clear(): void {
    this.held.clear();
    this.interactQueued = false;
    this.jumpQueued = false;
    this.kneelQueued = false;
    this.knockQueued = false;
    this.turnQueued = 0;
    this.stick = { x: 0, y: 0 };
    this.runHeld = false;
    this.sneakHeld = false;
  }

  /** True while any movement key or the stick is active (used to cancel tap-to-walk). */
  isSteering(): boolean {
    return this.held.size > 0 || sign(this.stick.x) !== 0 || sign(this.stick.y) !== 0;
  }

  private axis(negative: Set<string>, positive: Set<string>): -1 | 0 | 1 {
    let value = 0;
    for (const code of this.held) {
      if (negative.has(code)) value -= 1;
      if (positive.has(code)) value += 1;
    }
    return value < 0 ? -1 : value > 0 ? 1 : 0;
  }

  drain(entityId: string, viewQuarter = 0): Intent[] {
    const intents: Intent[] = [];
    if (this.interactQueued) {
      intents.push({ type: "interact", entityId });
      this.interactQueued = false;
    }
    if (this.knockQueued) {
      intents.push({ type: "knock", entityId });
      this.knockQueued = false;
    }
    if (this.kneelQueued) {
      intents.push({ type: "kneel", entityId });
      this.kneelQueued = false;
    }
    if (this.jumpQueued) {
      intents.push({ type: "jump", entityId });
      this.jumpQueued = false;
    }
    const sx = this.axis(LEFT, RIGHT) || sign(this.stick.x);
    const sy = this.axis(UP, DOWN) || sign(this.stick.y);
    if (sx || sy) {
      const { dx, dy } = rotateStep(sx, sy, viewQuarter);
      // hold Shift, or push the stick all the way out, to run
      const run = this.runHeld || Math.hypot(this.stick.x, this.stick.y) >= RUN_STICK;
      intents.push({ type: "move", entityId, dx: dx as -1 | 0 | 1, dy: dy as -1 | 0 | 1, run, sneak: this.sneakHeld || this.sneakLatched, strafe: this.strafeHeld });
    }
    return intents;
  }
}
