import { useEffect, useRef, useState } from "react";
import { isTyping } from "./typing";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { InputState } from "../engine/input";
import { Icon, pocketIcon } from "./TerminalLink";

/**
 * On-screen controls for SALARYMAN.
 * - MENU is always visible (every device); quitting to THE OFFICE lives inside it.
 * - On touch screens: a joystick bottom left, and USE plus two turn buttons bottom right.
 * Gamepads (Xbox, ROG Ally) are polled here too: left stick moves (click it to sneak), X uses,
 * A jumps, B kneels, Y knocks,
 * LB/RB turn, View exits.
 */
type Props = {
  input: InputState;
  canTurn: boolean;
  onExit: () => void;
  pocketItems: { primary: string | null; secondary: string | null };
  /** Use whatever is held in a slot (drink it, read it). Tapping the held slot again, or the R key, calls this. */
  onUseItem?: (slot: number) => void;
  onActiveSlot?: (slot: number) => void;
  onStrike?: () => void;
  onGuard?: (on: boolean) => void;
  onDodge?: () => void;
  /** Open or close the SUITCASE (also the I key). */
  onSuitcase?: () => void;
  /** Number keys 3-6 (or keypad 3-6): the hidden briefcase slots. */
  onQuickSlot?: (n: number) => void;
  /** The four briefcase slots (3-6) and whether a briefcase is carried: holding the wheel opens all six. */
  extraItems?: readonly (string | null)[];
  hasBriefcase?: boolean;
};

/** Short screens (a phone held sideways): the walk stick rests beside the weapon wheel instead of above it, so the top
 * right stays clear for the bell, TERMINAL LINK and the FPS chip (user, Dec 18). */
function useShort(): boolean {
  const [short, setShort] = useState(() => typeof window !== "undefined" && window.innerHeight < 430);
  useEffect(() => { const f = () => setShort(window.innerHeight < 430); window.addEventListener("resize", f); return () => window.removeEventListener("resize", f); }, []);
  return short;
}

/** One size for the two circles at the bottom: the walk stick and the weapon wheel (user, Dec 17). */
const WHEEL = 116;

const amber = "#ffb347";

function useCoarsePointer(): boolean {
  const [coarse, setCoarse] = useState(() => typeof window !== "undefined" && window.matchMedia?.("(pointer: coarse)").matches);
  useEffect(() => {
    const mq = window.matchMedia?.("(pointer: coarse)");
    if (!mq) return;
    const on = () => setCoarse(mq.matches);
    mq.addEventListener?.("change", on);
    return () => mq.removeEventListener?.("change", on);
  }, []);
  return !!coarse;
}

function useGamepad(input: InputState, canTurn: boolean, onExit: () => void) {
  const exitRef = useRef(onExit);
  exitRef.current = onExit;
  useEffect(() => {
    let raf = 0;
    const prev: boolean[] = [];
    let stickActive = false;
    const poll = () => {
      const pads = navigator.getGamepads?.() ?? [];
      const pad = [...pads].find(Boolean);
      if (pad) {
        const x = pad.axes[0] ?? 0;
        const y = pad.axes[1] ?? 0;
        const active = Math.abs(x) > 0.35 || Math.abs(y) > 0.35;
        if (active || stickActive) input.setStick(active ? x : 0, active ? y : 0);
        stickActive = active;
        const pressed = (i: number) => !!pad.buttons[i]?.pressed;
        const edge = (i: number) => pressed(i) && !prev[i];
        if (edge(2)) input.pressInteract(); // X
        if (edge(0)) input.pressJump(); // A
        if (edge(1)) input.pressKneel(); // B
        if (edge(3)) input.pressKnock(); // Y
        if (edge(10)) input.toggleSneak(); // left stick click
        if (canTurn && edge(4)) input.pressTurn(-1); // LB
        if (canTurn && edge(5)) input.pressTurn(1); // RB
        if (edge(8)) exitRef.current(); // View
        pad.buttons.forEach((b, i) => (prev[i] = b.pressed));
      }
      raf = requestAnimationFrame(poll);
    };
    raf = requestAnimationFrame(poll);
    return () => cancelAnimationFrame(raf);
  }, [input, canTurn]);
}

/** Floating stick: it appears wherever the left thumb lands, in the lower left of the screen. */
function Joystick({ input }: { input: InputState }) {
  const short = useShort();
  const [base, setBase] = useState<{ x: number; y: number } | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const origin = useRef<{ x: number; y: number; id: number; left: number; top: number } | null>(null);
  const R = 64; // a longer throw: the stick is less twitchy under the thumb
  const move = (e: ReactPointerEvent) => {
    const o = origin.current;
    if (!o || o.id !== e.pointerId) return;
    let dx = e.clientX - o.x;
    let dy = e.clientY - o.y;
    const len = Math.hypot(dx, dy);
    if (len > R) { dx = (dx / len) * R; dy = (dy / len) * R; }
    setKnob({ x: dx, y: dy });
    input.setStick(dx / R, dy / R);
  };
  const end = () => {
    origin.current = null;
    setBase(null);
    setKnob({ x: 0, y: 0 });
    input.setStick(0, 0);
  };
  return (
    <div
      data-testid="sim-joystick"
      className="touch-none"
      style={{ position: "absolute", right: 0, bottom: 0, width: short ? "62%" : "50%", height: short ? "70%" : "48%" }}
      onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        origin.current = { x: e.clientX, y: e.clientY, id: e.pointerId, left: r.left, top: r.top };
        e.currentTarget.setPointerCapture(e.pointerId);
        setBase({ x: e.clientX - r.left, y: e.clientY - r.top });
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      {/* the walk stick: a ring the same size as the weapon wheel, resting in the corner; it follows your thumb */}
      <div className="pointer-events-none absolute rounded-full" style={{ width: WHEEL, height: WHEEL, ...(base ? { left: base.x - WHEEL / 2, top: base.y - WHEEL / 2 } : (short ? { right: 18 + WHEEL + 56, bottom: "calc(env(safe-area-inset-bottom, 0px) + 18px)" } : { right: 18, bottom: `calc(env(safe-area-inset-bottom, 0px) + ${18 + WHEEL + 14}px)` })), background: "rgba(0,0,0,.35)", boxShadow: `0 0 0 3px ${amber}` }}>
        <div className="absolute rounded-full" style={{ width: 40, height: 40, left: WHEEL / 2 - 20 + (base ? knob.x : 0), top: WHEEL / 2 - 20 + (base ? knob.y : 0), background: "#000", border: `2px solid ${amber}` }} />
      </div>
    </div>
  );
}

function PadButton({ label, onPress, testId, small, on }: { label: string; onPress: () => void; testId: string; small?: boolean; on?: boolean }) {
  return (
    <button
      type="button"
      data-testid={testId}
      onPointerDown={(e) => { e.preventDefault(); onPress(); }}
      className={`${small ? "h-14 w-14 text-[11px]" : "h-20 w-20 text-base"} touch-none select-none rounded-full border-2 font-mono font-semibold tracking-wider`}
      style={{ color: on ? "#fff0c6" : amber, background: on ? "#3a2a10" : "#000", borderColor: on ? "#fff0c6" : amber }}
    >
      {label}
    </button>
  );
}


/**
 * The weapon wheel (POCKETS), bottom-right. Two halves: the lit half is what is in your hand (tap it to use it),
 * the other half is your other hand (tap it to switch). With a briefcase, hold the wheel and it opens into six:
 * point at an item and let go to put it in your hand. The small case beside it opens the SUITCASE.
 */
function WeaponWheel({ items, extra, briefcase, active, onUse, onSwitch, onPickExtra, onSuitcase, left = false }: { left?: boolean; items: { primary: string | null; secondary: string | null }; extra: readonly (string | null)[]; briefcase: boolean; active: number; onUse: (slot: number) => void; onSwitch: (slot: number) => void; onPickExtra: (n: number) => void; onSuitcase?: () => void }) {
  const [open, setOpen] = useState(false);
  const [aim, setAim] = useState<number | null>(null);
  const press = useRef<{ x: number; y: number; t: number; timer: number; cx: number; cy: number } | null>(null);
  // six around the ring when open: your two hands and the four briefcase slots
  const ring: Array<{ label: string | null; slot: number }> = [{ label: items.primary, slot: 0 }, { label: items.secondary, slot: 1 }, ...extra.map((label, i) => ({ label, slot: i + 3 }))];
  const sectorAt = (x: number, y: number, cx: number, cy: number) => {
    if (left) x = cx - (x - cx); // on the left the fan opens up and to the right: mirror it
    const a = (Math.atan2(y - cy, x - cx) * 180) / Math.PI; // -180..180, 0 = east
    // the ring fans out up and to the left of the corner: from straight up (-90) round to straight left (180)
    const t = ((a + 360) % 360); // 0..360
    const from = 180, to = 270; // left .. up, measured on the 0..360 circle
    const clamped = Math.min(to, Math.max(from, t < 90 ? 360 : t));
    return Math.min(5, Math.floor(((clamped - from) / (to - from)) * 6));
  };
  const end = (e: ReactPointerEvent) => {
    const p = press.current;
    press.current = null;
    if (!p) return;
    window.clearTimeout(p.timer);
    if (open) {
      const pick = aim;
      setOpen(false); setAim(null);
      if (pick === null) return;
      const r = ring[pick];
      if (r.slot <= 1) onSwitch(r.slot); else onPickExtra(r.slot);
      return;
    }
    // a tap: which half? the lit (held) half is up-left of the diagonal, the other hand down-right
    const upLeft = (e.clientX - p.cx) + (e.clientY - p.cy) < 0;
    const half = upLeft ? 0 : 1;
    if (half === active) onUse(active); else onSwitch(half);
  };
  const R = 160; // ring radius when open: six 40 px items fit on the quarter circle up and left of the corner
  return (
    <>
      <button type="button" data-testid="button-suitcase" aria-label="SUITCASE"
        onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); onSuitcase?.(); }}
        className="sm-pocket grid touch-none place-items-center rounded-full"
        style={{ position: "absolute", [left ? "left" : "right"]: 18 + WHEEL + 10, bottom: "calc(env(safe-area-inset-bottom, 0px) + 22px)", width: 40, height: 40, background: "#000", border: `1px solid ${amber}`, color: amber, zIndex: 20 }}
      >{Icon.case}</button>
      <div
        data-testid="panel-pockets"
        className="sm-pocket pointer-events-auto touch-none select-none"
        onPointerDown={(e) => {
          e.preventDefault(); e.stopPropagation();
          const r = e.currentTarget.getBoundingClientRect();
          e.currentTarget.setPointerCapture(e.pointerId);
          const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
          const timer = briefcase ? window.setTimeout(() => setOpen(true), 320) : 0;
          press.current = { x: e.clientX, y: e.clientY, t: Date.now(), timer, cx, cy };
        }}
        onPointerMove={(e) => { const p = press.current; if (p && open) setAim(sectorAt(e.clientX, e.clientY, p.cx, p.cy)); }}
        onPointerUp={end}
        onPointerCancel={() => { const p = press.current; if (p) window.clearTimeout(p.timer); press.current = null; setOpen(false); setAim(null); }}
        style={{ position: "absolute", [left ? "left" : "right"]: 18, bottom: "calc(env(safe-area-inset-bottom, 0px) + 18px)", width: WHEEL, height: WHEEL, borderRadius: "50%", background: "#000", boxShadow: `0 0 0 3px ${amber}, 0 0 14px rgba(0,0,0,.7)`, zIndex: 20, overflow: "visible" }}
      >
        <svg aria-hidden="true" viewBox="0 0 100 100" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none" }}>
          <circle cx="50" cy="50" r="50" fill="#000" />
          {/* the lit half: the hand you are holding */}
          <path d={active === 0 ? "M 14.6 85.4 A 50 50 0 0 1 85.4 14.6 Z" : "M 85.4 14.6 A 50 50 0 0 1 14.6 85.4 Z"} fill="rgba(255,179,71,.22)" />
          <line x1="14.6" y1="85.4" x2="85.4" y2="14.6" stroke={amber} strokeWidth="1.5" />
          <circle cx="50" cy="50" r="11" fill="#000" stroke={amber} strokeWidth="1.5" />
        </svg>
        <span data-testid="pockets-slot-primary" style={{ position: "absolute", left: "18%", top: "18%", color: active === 0 ? "#fff0c6" : amber, opacity: active === 0 ? 1 : 0.55, transform: "scale(1.25)" }}>{pocketIcon(items.primary)}</span>
        <span data-testid="pockets-slot-secondary" style={{ position: "absolute", right: "18%", bottom: "18%", color: active === 1 ? "#fff0c6" : amber, opacity: active === 1 ? 1 : 0.55, transform: "scale(1.25)" }}>{pocketIcon(items.secondary)}</span>
        {open && (
          <div data-testid="panel-wheel-open" style={{ position: "absolute", left: "50%", top: "50%", width: 0, height: 0, pointerEvents: "none" }}>
            {ring.map((r, i) => {
              const ang = ((180 + (i + 0.5) * (90 / 6)) * Math.PI) / 180;
              const x = (left ? -1 : 1) * Math.cos(ang) * R, y = Math.sin(ang) * R;
              const on = aim === i;
              return (
                <div key={i} style={{ position: "absolute", left: x - 20, top: y - 20, width: 40, height: 40, borderRadius: "50%", background: "#000", border: `2px solid ${on ? "#fff0c6" : amber}`, color: on ? "#fff0c6" : amber, display: "grid", placeItems: "center", boxShadow: on ? "0 0 10px rgba(255,240,198,.6)" : "none", transform: on ? "scale(1.15)" : "none" }}>
                  {r.label ? pocketIcon(r.label) : <span style={{ fontSize: 10, opacity: 0.6 }}>{r.slot <= 1 ? (r.slot === 0 ? "L" : "R") : r.slot}</span>}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}

/** Phone gestures on the floor (no action buttons): swipe up jumps, down kneels, left or right dodges, a long press
 *  toggles sneaking, a double tap strikes and a double tap held guards. Single taps still walk and act. */
function useFloorGestures(enabled: boolean, h: { jump: () => void; kneel: () => void; dodge?: () => void; sneak: () => void; strike?: () => void; guard?: (on: boolean) => void }) {
  const ref = useRef(h);
  ref.current = h;
  useEffect(() => {
    if (!enabled) return;
    let start: { x: number; y: number; t: number; id: number } | null = null;
    let lastTap: { x: number; y: number; t: number } | null = null;
    let longTimer = 0, guardTimer = 0, guarding = false, consumed = false;
    // a quick two-finger tap says hello in passing (the same as H): both fingers down and up fast, barely moved
    const fingers = new Map<number, { x: number; y: number; t: number }>();
    let pair: { t: number; moved: boolean } | null = null;
    const onUi = (t: EventTarget | null) => !!(t as HTMLElement | null)?.closest?.("button, input, [data-testid='sim-joystick'], [data-testid='panel-pockets'], [role='dialog'], .ascii-frame");
    const down = (e: PointerEvent) => {
      if (e.pointerType === "mouse" || onUi(e.target)) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY, t: Date.now() });
      if (fingers.size === 2) {
        const first = [...fingers.values()][0];
        pair = Date.now() - first.t < 220 ? { t: Date.now(), moved: false } : null;
        window.clearTimeout(longTimer);
        consumed = true;
        return;
      }
      start = { x: e.clientX, y: e.clientY, t: Date.now(), id: e.pointerId };
      consumed = false;
      longTimer = window.setTimeout(() => { consumed = true; ref.current.sneak(); }, 600);
      // a second tap that stays down guards
      if (lastTap && Date.now() - lastTap.t < 300 && Math.hypot(e.clientX - lastTap.x, e.clientY - lastTap.y) < 30) {
        window.clearTimeout(longTimer);
        consumed = true;
        ref.current.strike?.();
        guardTimer = window.setTimeout(() => { guarding = true; ref.current.guard?.(true); }, 260);
        lastTap = null;
      }
    };
    const move = (e: PointerEvent) => {
      const f = fingers.get(e.pointerId);
      if (f && pair && Math.hypot(e.clientX - f.x, e.clientY - f.y) > 14) pair.moved = true;
      if (!start || e.pointerId !== start.id) return;
      if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 12) window.clearTimeout(longTimer);
    };
    const up = (e: PointerEvent) => {
      const had = fingers.delete(e.pointerId);
      if (had && pair && fingers.size === 0) {
        if (!pair.moved && Date.now() - pair.t < 300) window.dispatchEvent(new KeyboardEvent("keydown", { code: "KeyH", key: "h" }));
        pair = null;
      }
      window.clearTimeout(longTimer); window.clearTimeout(guardTimer);
      if (guarding) { guarding = false; ref.current.guard?.(false); }
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x, dy = e.clientY - start.y, dt = Date.now() - start.t;
      const dist = Math.hypot(dx, dy);
      if (!consumed && dist > 50 && dt < 450) {
        if (Math.abs(dy) > Math.abs(dx)) (dy < 0 ? ref.current.jump : ref.current.kneel)();
        else ref.current.dodge?.();
      } else if (!consumed && dist < 14 && dt < 250) lastTap = { x: e.clientX, y: e.clientY, t: Date.now() };
      start = null;
    };
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
    };
  }, [enabled]);
}

/** POCKETS (old two-disc cluster, kept for reference): two round quick slots at the bottom right, primary (larger) and secondary. Icons only. Everything else lives in the SUITCASE. */
function PocketSlots({ items, active, onPick, onSuitcase }: { items: { primary: string | null; secondary: string | null }; active: number; onPick: (slot: number) => void; onSuitcase?: () => void }) {
  return (
    <div
      data-testid="panel-pockets"
      className="pointer-events-auto z-20"
      style={{ position: "absolute", right: 18, bottom: "calc(env(safe-area-inset-bottom, 0px) + 18px)", width: 168, height: 124 }}
    >
      {/* a loose cluster: the primary slot big at the corner, the secondary perched up on its shoulder, the case off to the side */}
      <button
        type="button"
        data-testid="button-suitcase"
        aria-label="SUITCASE"
        onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); (e.currentTarget as HTMLButtonElement).dataset.down = String(Date.now()); onSuitcase?.(); }}
        // some pages swallow pointerdown: a click with no recent pointerdown still opens it
        onClick={(e) => { if (Date.now() - Number((e.currentTarget as HTMLButtonElement).dataset.down ?? 0) > 600) onSuitcase?.(); }}
        className="sm-pocket grid touch-none place-items-center rounded-full isolate overflow-hidden"
        style={{ position: "absolute", right: 100, bottom: 0, width: 56, height: 56, background: "#000", boxShadow: `0 0 0 2px ${amber}, 0 0 12px rgba(0,0,0,.8)`, border: "none", color: amber }}
      ><svg aria-hidden="true" viewBox="0 0 100 100" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: -1 }}><circle cx="50" cy="50" r="50" fill="#000" /></svg><span style={{ position: "relative" }}>{Icon.case}</span></button>
      {(["SECONDARY", "PRIMARY"] as const).map((slot) => {
        const i = slot === "PRIMARY" ? 0 : 1;
        const item = i === 0 ? items.primary : items.secondary;
        const on = active === i;
        // one height line with the maps (124): the primary at the corner, the secondary perched so its top meets that line
        const size = i === 0 ? 92 : 66;
        return (
          <button
            key={slot}
            type="button"
            data-testid={`pockets-slot-${slot.toLowerCase()}`}
            aria-label={item ?? `${slot.toLowerCase()} slot, empty`}
            onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); (e.currentTarget as HTMLButtonElement).dataset.down = String(Date.now()); onPick(i); }}
            onClick={(e) => { if (Date.now() - Number((e.currentTarget as HTMLButtonElement).dataset.down ?? 0) > 600) onPick(i); }}
            className="sm-pocket grid touch-none select-none place-items-center rounded-full isolate overflow-hidden"
            style={{ position: "absolute", ...(i === 0 ? { right: 0, bottom: 0 } : { right: 76, bottom: 58 }), width: size, height: size, background: "#000", backgroundColor: "#000", border: "none", color: on ? "#fff0c6" : amber, boxShadow: `0 0 0 2px ${amber}${on ? ", 0 0 0 4px #000, 0 0 0 6px #fff0c6" : ""}, 0 0 12px rgba(0,0,0,.8)` }}
          >
            <svg aria-hidden="true" viewBox="0 0 100 100" style={{ position: "absolute", inset: 0, width: "100%", height: "100%", pointerEvents: "none", zIndex: -1 }}><circle cx="50" cy="50" r="50" fill="#000" /></svg>
            <span style={{ position: "relative" }}>{pocketIcon(item)}</span>
          </button>
        );
      })}
    </div>
  );
}

export { useCoarsePointer };
export function SimControls({ input, canTurn: _canTurn, onExit, pocketItems, onUseItem, onActiveSlot, onStrike, onGuard, onSuitcase, onQuickSlot, onDodge, extraItems, hasBriefcase, useHint, minimal }: Props & { useHint?: string; /** SIMPLE view on a phone: no walk stick, tap to walk (user, Dec 21: fewer controls, nothing else nerfed) */ minimal?: boolean }) {
  const quickRef = useRef(onQuickSlot);
  quickRef.current = onQuickSlot;
  const suitRef = useRef(onSuitcase);
  suitRef.current = onSuitcase;
  const touch = useCoarsePointer();
  const [active, setActive] = useState(0);
  const activeRef = useRef(0);
  activeRef.current = active;
  useEffect(() => { onActiveSlot?.(active); }, [active, onActiveSlot]);
  const useRefFn = useRef(onUseItem);
  useRefFn.current = onUseItem;
  // 1 and 2 pick the primary and secondary slot, R uses what is held
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const num = /^(Digit|Numpad)([1-6])$/.exec(e.code);
      if (num && num[2] === "1") setActive(0);
      else if (num && num[2] === "2") setActive(1);
      else if (num) quickRef.current?.(Number(num[2]));
      else if (e.code === "KeyR") useRefFn.current?.(activeRef.current);
      else if (e.code === "KeyI") suitRef.current?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const short = useShort();
  const [sneakOn, setSneakOn] = useState(false);
  useFloorGestures(touch, { jump: () => input.pressJump(), kneel: () => input.pressKneel(), dodge: onDodge, sneak: () => setSneakOn(input.toggleSneak()), strike: onStrike, guard: onGuard });
  useGamepad(input, _canTurn, onExit);
  return (
    <>
      <button
        type="button"
        data-testid="button-sim-menu"
        onClick={onExit}
        aria-label="Terminal link"
        className={`absolute right-3 top-3 z-20 grid place-items-center border sm:right-6 sm:top-5 ${touch ? "h-9 w-9" : "h-11 w-11"}`}
        style={{ color: amber, background: "#000", borderColor: amber }}
      >
        {Icon.link}
      </button>
      {/* one hand on a phone (user, Dec 18): what you can use or talk to shows as a USE button beside the walk stick, which
          rests above the weapon wheel in the bottom-right corner (user, Dec 18: "weapon wheel old location, joystick above") */}
      {touch && useHint && (
        <button type="button" data-testid="button-use-context" onClick={() => input.pressInteract()}
          className="pointer-events-auto absolute z-20 font-mono text-[12px] tracking-[0.18em]"
          style={{ ...(short || minimal ? { right: 18, bottom: `calc(env(safe-area-inset-bottom, 0px) + ${18 + WHEEL + 12}px)` } : { right: 18 + WHEEL + 12, bottom: `calc(env(safe-area-inset-bottom, 0px) + ${18 + WHEEL + 14 + (WHEEL - 44) / 2}px)` }), minHeight: 44, maxWidth: `min(260px, calc(100vw - ${(short || minimal ? 18 : 18 + WHEEL + 12) + 18}px))`, padding: "6px 14px", lineHeight: 1.35, textAlign: "left", background: "#000", color: "#fff0c6", border: `2px solid ${amber}`, borderRadius: 24, boxShadow: "0 0 14px rgba(0,0,0,.8)" }}>
          ▸ {useHint}
        </button>
      )}
      <WeaponWheel left={false} items={pocketItems} extra={extraItems ?? [null, null, null, null]} briefcase={!!hasBriefcase} active={active} onSuitcase={onSuitcase}
        onUse={(i) => onUseItem?.(i)} onSwitch={(i) => setActive(i)} onPickExtra={(n) => { setActive(0); onQuickSlot?.(n); }} />
      {touch && !minimal && (
        <div className="pointer-events-none absolute inset-0 z-10">
          <div className="pointer-events-auto">
            <Joystick input={input} />
          </div>
        </div>
      )}
    </>
  );
}
