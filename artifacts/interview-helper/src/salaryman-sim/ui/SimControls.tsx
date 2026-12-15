import { useEffect, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent } from "react";
import type { InputState } from "../engine/input";

/**
 * On-screen controls for SALARYMAN.
 * - MENU is always visible (every device); quitting to THE OFFICE lives inside it.
 * - On touch screens: a joystick bottom left, and USE plus two turn buttons bottom right.
 * Gamepads (Xbox, ROG Ally) are polled here too: left stick moves, X uses,
 * LB/RB turn, View exits.
 */
type Props = {
  input: InputState;
  canTurn: boolean;
  onExit: () => void;
  pocketItems: { primary: string | null; secondary: string | null };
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

function Joystick({ input }: { input: InputState }) {
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const origin = useRef<{ x: number; y: number; id: number } | null>(null);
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
    setKnob({ x: 0, y: 0 });
    input.setStick(0, 0);
  };
  return (
    <div
      data-testid="sim-joystick"
      className="absolute left-6 h-32 w-32 touch-none rounded-full"
      style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 24px)" }}
      onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        origin.current = { x: r.left + r.width / 2, y: r.top + r.height / 2, id: e.pointerId };
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div
        className={`pointer-events-none absolute left-1/2 top-1/2 h-12 w-12 rounded-full bg-[#ffb347]/30 ${knob.x || knob.y ? "" : "opacity-0"}`}
        style={{ transform: `translate(calc(-50% + ${knob.x}px), calc(-50% + ${knob.y}px))` }}
      />
    </div>
  );
}

function PadButton({ label, onPress, testId }: { label: string; onPress: () => void; testId: string }) {
  return (
    <button
      type="button"
      data-testid={testId}
      onPointerDown={(e) => { e.preventDefault(); onPress(); }}
      className="h-14 w-14 touch-none select-none rounded-full border border-[#ffb347]/50 bg-black/40 font-mono text-xs tracking-widest"
      style={{ color: amber }}
    >
      {label}
    </button>
  );
}

/** Right stick: push left or right to turn the view a quarter, like an Xbox right stick. */
function TurnStick({ input }: { input: InputState }) {
  const [knob, setKnob] = useState(0);
  const origin = useRef<{ x: number; id: number } | null>(null);
  const armed = useRef(true);
  const R = 40;
  const move = (e: ReactPointerEvent) => {
    const o = origin.current;
    if (!o || o.id !== e.pointerId) return;
    const dx = Math.max(-R, Math.min(R, e.clientX - o.x));
    setKnob(dx);
    const v = dx / R;
    if (armed.current && Math.abs(v) > 0.6) { armed.current = false; input.pressTurn(v < 0 ? -1 : 1); }
    else if (Math.abs(v) < 0.25) armed.current = true;
  };
  const end = () => { origin.current = null; armed.current = true; setKnob(0); };
  return (
    <div
      data-testid="sim-turn-stick"
      className="absolute right-6 h-24 w-28 touch-none rounded-full"
      style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 24px)" }}
      onPointerDown={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        origin.current = { x: r.left + r.width / 2, id: e.pointerId };
        e.currentTarget.setPointerCapture(e.pointerId);
        move(e);
      }}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
    >
      <div
        className={`pointer-events-none absolute left-1/2 top-1/2 h-10 w-10 rounded-full bg-[#ffb347]/30 ${knob ? "" : "opacity-0"}`}
        style={{ transform: `translate(calc(-50% + ${knob}px), -50%)` }}
      />
    </div>
  );
}

const POCKET_SLOTS = ["PRIMARY", "SECONDARY"] as const;

/** POCKETS: two quick slots, primary and secondary, like Zelda. Everything else lives in the SUITCASE; bags add carry room. Items arrive with the item system. */
function PocketsWheel({ onClose, items, hover, active, onPick }: { onClose: () => void; items: { primary: string | null; secondary: string | null }; hover: number | null; active: number; onPick: (slot: number) => void }) {
  return (
    <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-black/55" data-testid="panel-pockets">
      <div className="relative h-60 w-60">
        {POCKET_SLOTS.map((slot, i) => (
          <button
            key={slot}
            type="button"
            data-testid={`pockets-slot-${slot.toLowerCase()}`}
            onClick={(e) => { e.stopPropagation(); onPick(i); }}
            className={`pointer-events-auto absolute grid h-20 w-20 place-items-center rounded-full border bg-black/70 font-mono text-[9px] tracking-widest ${hover === i ? "border-[#fff0c6] text-[#fff0c6]" : active === i ? "border-[#ffb347] text-[#ffb347]" : "border-[#ffb347]/40 text-[#ffb347]/60"}`}
            style={{ left: `calc(50% + ${i === 0 ? -64 : 64}px - 40px)`, top: "calc(50% - 40px)" }}
          >
            {(slot === "PRIMARY" ? items.primary : items.secondary) ?? slot}
          </button>
        ))}
        <div className="absolute left-1/2 top-[calc(50%+56px)] -translate-x-1/2 font-mono text-[10px] tracking-[0.3em] text-[#ffb347]">POCKETS</div>
      </div>
    </div>
  );
}

export function SimControls({ input, canTurn, onExit, pocketItems }: Props) {
  const touch = useCoarsePointer();
  const [pockets, setPockets] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  const hold = useRef<{ x: number; id: number; at: number; moved: boolean } | null>(null);
  useGamepad(input, canTurn, onExit);
  const slotAt = (dx: number) => (dx < -18 ? 0 : dx > 18 ? 1 : null);
  const pick = (slot: number) => { setActive(slot); setPockets(false); setHover(null); };
  return (
    <>
      <button
        type="button"
        data-testid="button-sim-menu"
        onClick={onExit}
        aria-label="Menu"
        className="absolute right-3 top-3 z-20 min-h-11 min-w-11 px-3 font-mono text-sm tracking-[0.2em] sm:right-6 sm:top-5"
        style={{ color: amber }}
      >
        MENU
      </button>
      {touch && pockets && <PocketsWheel onClose={() => setPockets(false)} items={pocketItems} hover={hover} active={active} onPick={pick} />}
      {touch && (
        <div className="pointer-events-none absolute inset-0 z-10">
          <div className="pointer-events-auto">
            <Joystick input={input} />
            {canTurn && <TurnStick input={input} />}
          </div>
          <div
            className="pointer-events-auto absolute right-6 flex items-end gap-3"
            style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 136px)" }}
          >
            <PadButton testId="button-sim-use" label="USE" onPress={() => input.pressInteract()} />
            <button
              type="button"
              data-testid="button-sim-pockets"
              // hold and swipe left (primary) or right (secondary), release to pick; a quick tap opens the wheel to tap a slot
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                hold.current = { x: e.clientX, id: e.pointerId, at: Date.now(), moved: false };
                setPockets(true);
              }}
              onPointerMove={(e) => {
                const h = hold.current;
                if (!h || h.id !== e.pointerId) return;
                const slot = slotAt(e.clientX - h.x);
                if (slot !== null) h.moved = true;
                setHover(slot);
              }}
              onPointerUp={(e) => {
                const h = hold.current;
                hold.current = null;
                if (!h) return;
                const slot = slotAt(e.clientX - h.x);
                if (slot !== null) pick(slot);
                else if (Date.now() - h.at > 400) { setPockets(false); setHover(null); }
              }}
              onPointerCancel={() => { hold.current = null; setPockets(false); setHover(null); }}
              className="h-16 w-16 touch-none select-none rounded-full border border-[#ffb347]/60 bg-black/40 font-mono text-[9px] tracking-widest"
              style={{ color: amber }}
            >
              POCKETS
            </button>
          </div>
        </div>
      )}
    </>
  );
}
