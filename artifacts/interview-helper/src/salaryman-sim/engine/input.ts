import type { Intent } from "./types";

/**
 * Keyboard → intents. Keeps held keys and one-shot presses; each sim tick
 * drains them into plain Intent objects. No DOM here: the widget forwards
 * KeyboardEvent.code values.
 */
const UP = new Set(["KeyW", "ArrowUp"]);
const DOWN = new Set(["KeyS", "ArrowDown"]);
const LEFT = new Set(["KeyA", "ArrowLeft"]);
const RIGHT = new Set(["KeyD", "ArrowRight"]);
const INTERACT = new Set(["KeyE", "Enter", "Space"]);

export function isSimKey(code: string): boolean {
  return UP.has(code) || DOWN.has(code) || LEFT.has(code) || RIGHT.has(code) || INTERACT.has(code);
}

export class InputState {
  private held = new Set<string>();
  private interactQueued = false;

  keyDown(code: string, repeat = false): void {
    if (INTERACT.has(code)) {
      if (!repeat) this.interactQueued = true;
      return;
    }
    this.held.add(code);
  }

  keyUp(code: string): void {
    this.held.delete(code);
  }

  clear(): void {
    this.held.clear();
    this.interactQueued = false;
  }

  private axis(negative: Set<string>, positive: Set<string>): -1 | 0 | 1 {
    let value = 0;
    for (const code of this.held) {
      if (negative.has(code)) value -= 1;
      if (positive.has(code)) value += 1;
    }
    return value < 0 ? -1 : value > 0 ? 1 : 0;
  }

  drain(entityId: string): Intent[] {
    const intents: Intent[] = [];
    if (this.interactQueued) {
      intents.push({ type: "interact", entityId });
      this.interactQueued = false;
    }
    const dx = this.axis(LEFT, RIGHT);
    const dy = this.axis(UP, DOWN);
    if (dx || dy) intents.push({ type: "move", entityId, dx, dy });
    return intents;
  }
}
