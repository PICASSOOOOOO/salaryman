import { useEffect, useRef, useState } from "react";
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
};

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
  const [base, setBase] = useState<{ x: number; y: number } | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const origin = useRef<{ x: number; y: number; id: number; left: number; top: number } | null>(null);
  const R = 48;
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
      className="absolute bottom-0 left-0 h-[42%] w-1/2 touch-none"
      onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        origin.current = { x: e.clientX, y: e.clientY, id: e.pointerId, left: r.left, top: r.top };
        e.currentTarget.setPointerCapture(e.pointerId);
        setBase({ x: e.clientX - r.left, y: e.clientY - r.top });
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      {base && (
        <div
          className="pointer-events-none absolute h-12 w-12 rounded-full bg-[#ffb347]/30"
          style={{ left: base.x + knob.x - 24, top: base.y + knob.y - 24 }}
        />
      )}
    </div>
  );
}

function PadButton({ label, onPress, testId, small, on }: { label: string; onPress: () => void; testId: string; small?: boolean; on?: boolean }) {
  return (
    <button
      type="button"
      data-testid={testId}
      onPointerDown={(e) => { e.preventDefault(); onPress(); }}
      className={`${small ? "h-14 w-14 text-[11px]" : "h-20 w-20 text-base"} touch-none select-none rounded-full border-2 font-mono font-semibold tracking-wider ${on ? "border-[#fff0c6] bg-[#3a2a10]" : "border-[#ffb347] bg-black/85"}`}
      style={{ color: on ? "#fff0c6" : amber }}
    >
      {label}
    </button>
  );
}

/** POCKETS: two round quick slots at the bottom right, primary (larger) and secondary. Icons only. Everything else lives in the SUITCASE. */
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

export function SimControls({ input, canTurn: _canTurn, onExit, pocketItems, onUseItem, onActiveSlot, onStrike, onGuard, onSuitcase, onQuickSlot , onDodge}: Props) {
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
  const [sneakOn, setSneakOn] = useState(false);
  useGamepad(input, _canTurn, onExit);
  return (
    <>
      <button
        type="button"
        data-testid="button-sim-menu"
        onClick={onExit}
        aria-label="Terminal link"
        className="absolute right-3 top-3 z-20 grid h-11 w-11 place-items-center border sm:right-6 sm:top-5"
        style={{ color: amber, background: "#000", borderColor: amber }}
      >
        {Icon.link}
      </button>
      <PocketSlots onSuitcase={onSuitcase} items={pocketItems} active={active} onPick={(i) => { setActive(i); onUseItem?.(i); }} />
      {touch && (
        <div className="pointer-events-none absolute inset-0 z-10">
          <div className="pointer-events-auto">
            <Joystick input={input} />
          </div>
          <div
            className="pointer-events-auto absolute right-6 flex items-end gap-3"
            style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 100px)" }}
          >
            <div className="grid grid-cols-2 items-end gap-2">
              <PadButton small testId="button-sim-jump" label="JUMP" onPress={() => input.pressJump()} />
              <PadButton small testId="button-sim-knock" label="KNOCK" onPress={() => input.pressKnock()} />
              <PadButton small testId="button-sim-kneel" label="KNEEL" onPress={() => input.pressKneel()} />
              <PadButton small testId="button-sim-sneak" label="SNEAK" on={sneakOn} onPress={() => setSneakOn(input.toggleSneak())} />
              {onDodge && <PadButton small testId="button-sim-dodge" label="DODGE" onPress={() => onDodge()} />}
            </div>
            <div className="flex flex-col items-center gap-3">
              <button
                type="button"
                data-testid="button-sim-fight"
                onPointerDown={(e) => { e.preventDefault(); onStrike?.(); const t = window.setTimeout(() => onGuard?.(true), 260); (e.currentTarget as HTMLButtonElement).dataset.t = String(t); }}
                onPointerUp={(e) => { window.clearTimeout(Number((e.currentTarget as HTMLButtonElement).dataset.t)); onGuard?.(false); }}
                onPointerCancel={() => onGuard?.(false)}
                className="h-16 w-16 touch-none select-none rounded-full border-2 border-[#ff5a6e] bg-black/85 font-mono text-[11px] font-semibold tracking-wider"
                style={{ color: "#ff5a6e" }}
              >FIGHT</button>
              <PadButton testId="button-sim-use" label="USE" onPress={() => input.pressInteract()} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
