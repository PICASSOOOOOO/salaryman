/**
 * Key mapping (user, Dec 18: "in settings have a key mapping system"). Every action has a default key; the
 * player can bind it to any other. A capturing listener translates the pressed key into the action's default
 * key before any game handler sees it, so the rest of the sim keeps reading its usual codes. A default key
 * whose action was moved elsewhere (and that is not bound to anything) does nothing. Arrows, Enter and Ctrl
 * stay as fixed extras. Saved as salaryman.keys (travels with the account save).
 */
export interface KeyAction { id: string; label: string; code: string }

export const KEY_ACTIONS: KeyAction[] = [
  { id: "up", label: "MOVE UP", code: "KeyW" },
  { id: "down", label: "MOVE DOWN", code: "KeyS" },
  { id: "left", label: "MOVE LEFT", code: "KeyA" },
  { id: "right", label: "MOVE RIGHT", code: "KeyD" },
  { id: "use", label: "USE / TALK", code: "KeyF" },
  { id: "talk", label: "WALK TO NEAREST PERSON", code: "KeyT" },
  { id: "hail", label: "SAY HELLO IN PASSING", code: "KeyH" },
  { id: "chat", label: "TALK NEARBY (TYPE)", code: "Slash" },
  { id: "voice", label: "MIC ON / OFF (VOICE)", code: "KeyP" },
  // desktop (user, Dec 18): hold to speak while the mic is off, and one key to mute the game
  { id: "ptt", label: "HOLD TO SPEAK (MIC OFF)", code: "Backquote" },
  { id: "mute", label: "MUTE / UNMUTE SOUND", code: "KeyU" },
  { id: "turnL", label: "TURN VIEW LEFT", code: "KeyQ" },
  { id: "turnR", label: "TURN VIEW RIGHT", code: "KeyE" },
  { id: "run", label: "RUN", code: "ShiftLeft" },
  { id: "sneak", label: "SNEAK", code: "KeyC" },
  { id: "kneel", label: "KNEEL", code: "KeyX" },
  { id: "jump", label: "JUMP / VAULT", code: "Space" },
  { id: "strafe", label: "STRAFE (HOLD)", code: "KeyZ" },
  { id: "knock", label: "KNOCK", code: "KeyK" },
  { id: "fog", label: "PRIVACY FOG (IN AN OFFICE)", code: "KeyO" },
  { id: "radio", label: "RADIO ON / OFF", code: "KeyJ" },
  { id: "station", label: "NEXT RADIO STATION", code: "KeyL" },
  { id: "strike", label: "STRIKE", code: "KeyG" },
  { id: "guard", label: "GUARD (HOLD)", code: "KeyB" },
  { id: "dodge", label: "DODGE / ROLL", code: "KeyV" },
  { id: "item", label: "USE HELD ITEM", code: "KeyR" },
  { id: "case", label: "SUITCASE", code: "KeyI" },
  { id: "map", label: "TOWER MAP", code: "KeyM" },
];

const STORE = "salaryman.keys";
type Binds = Record<string, string>;

let binds: Binds = load();
const listeners = new Set<() => void>();

function load(): Binds {
  try { const raw = localStorage.getItem(STORE); return raw ? (JSON.parse(raw) as Binds) : {}; } catch { return {}; }
}
function save(): void {
  try { localStorage.setItem(STORE, JSON.stringify(binds)); } catch { /* storage may be blocked */ }
  listeners.forEach((f) => f());
}

export function keyFor(id: string): string {
  return binds[id] ?? KEY_ACTIONS.find((a) => a.id === id)?.code ?? "";
}
export function onKeymapChange(f: () => void): () => void { listeners.add(f); return () => { listeners.delete(f); }; }

/** Bind an action to a key; if another action had that key, the two swap. */
export function bindKey(id: string, code: string): void {
  const other = KEY_ACTIONS.find((a) => a.id !== id && keyFor(a.id) === code);
  if (other) binds[other.id] = keyFor(id);
  binds[id] = code;
  for (const a of KEY_ACTIONS) if (binds[a.id] === a.code) delete binds[a.id];
  save();
}
export function resetKeys(): void { binds = {}; save(); }

/** What the game should see for a pressed key: the default key of the action bound to it, null to swallow it, or the key itself. */
export function translate(code: string): string | null {
  for (const a of KEY_ACTIONS) if (keyFor(a.id) === code) return a.code;
  if (KEY_ACTIONS.some((a) => a.code === code)) return null; // a default key whose action moved away
  return code;
}

/** Short name for a key code: KeyW -> W, ShiftLeft -> SHIFT, Digit1 -> 1. */
export function keyName(code: string): string {
  if (code.startsWith("Key")) return code.slice(3);
  if (code.startsWith("Digit")) return code.slice(5);
  if (code.startsWith("Numpad")) return `NUM ${code.slice(6)}`;
  if (code.startsWith("Arrow")) return `${code.slice(5).toUpperCase()} ARROW`;
  const sym: Record<string, string> = { Backquote: "`", Slash: "/", Comma: ",", Period: ".", Semicolon: ";", Quote: "'", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\" };
  if (sym[code]) return sym[code];
  return code.replace(/Left|Right/, "").replace("Control", "CTRL").toUpperCase();
}

let capture: ((code: string) => void) | null = null;
/** The next key pressed goes to cb instead of the game (Escape cancels with null). */
export function captureNextKey(cb: ((code: string | null) => void) | null): void {
  capture = cb ? (c) => cb(c === "Escape" ? null : c) : null;
}

const synthetic = new WeakSet<Event>();
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);

function onKey(e: KeyboardEvent): void {
  if (synthetic.has(e) || typing(e.target)) return;
  if (!document.querySelector(".salaryman-sim")) return;
  if (capture) {
    e.preventDefault(); e.stopImmediatePropagation();
    if (e.type === "keydown" && !e.repeat) { const c = capture; capture = null; c(e.code); }
    return;
  }
  if (Object.keys(binds).length === 0) return;
  const to = translate(e.code);
  if (to === e.code) return;
  e.preventDefault(); e.stopImmediatePropagation();
  if (to === null) return;
  const out = new KeyboardEvent(e.type, { code: to, key: e.key, repeat: e.repeat, shiftKey: e.shiftKey, ctrlKey: e.ctrlKey, altKey: e.altKey, metaKey: e.metaKey, bubbles: true, cancelable: true });
  synthetic.add(out);
  (e.target ?? window).dispatchEvent(out);
}

// installed when the module loads, so it runs before any listener the widget adds
if (typeof window !== "undefined") {
  window.addEventListener("keydown", onKey, true);
  window.addEventListener("keyup", onKey, true);
}
