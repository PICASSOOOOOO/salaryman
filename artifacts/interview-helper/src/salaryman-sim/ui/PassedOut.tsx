import { useEffect, useState } from "react";
import { lockRemainingMs, PASS_OUT_LOCK_MS } from "../data/economy";
import { GrowingFlower } from "./GrowingFlower";

const amber = "#ffb347";
const cyan = "#00e5ff";

/** The clinic bed: you, asleep, with doctors on either side and a drip. */
const SCENE = String.raw`
        .--.                 .--.
       ( oo )     ~~~        ( oo )
       /|[]|\      |        /|[]|\
        |  |       |         |  |
   _____|__|_______|_________|__|_____
  |  []     .-""""""""""-.      []   |
  |    ()  /  z  Z  z     \   ()     |
  |  _____|_________________|______  |
  | |  ( -  - )   ___________      | |
  | |  \__==__/  |_fluids_  |      | |
  |_|____________|__________|______|_|
      ||                         ||
`;

function mmss(ms: number) {
  const total = Math.ceil(ms / 1000);
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}

/** Passing out: the player rests at the clinic for 15 minutes of real time. A break: hydrate, eat. */
export function PassedOut({ lockUntil, onDone }: { lockUntil: number; onDone: () => void }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(timer);
  }, []);
  const left = lockRemainingMs(lockUntil, now);
  useEffect(() => {
    if (left <= 0) onDone();
  }, [left, onDone]);
  return (
    <div data-testid="panel-passed-out" className="absolute inset-0 z-[60] flex flex-col items-center justify-center bg-black px-4 text-center font-mono" style={{ color: amber, backgroundColor: "#000" }}>
      <p className="text-[11px] tracking-[0.3em]" style={{ color: cyan }}>LUMEN CARE CLINIC · MEZZANINE</p>
      <pre className="my-4 max-w-full overflow-hidden border-0 p-0 text-[8px] leading-[9px] sm:text-[11px] sm:leading-[12px]" style={{ backgroundColor: "#000", color: amber }} aria-hidden>{SCENE}</pre>
      <GrowingFlower progress={1 - left / PASS_OUT_LOCK_MS} size={150} />
      <p className="text-sm tracking-[0.2em]">THE DOCTORS ARE GIVING YOU FLUIDS</p>
      <p data-testid="text-passed-out-timer" className="mt-3 text-3xl tracking-[0.3em]">{mmss(left)}</p>
      <p className="mt-3 max-w-[300px] text-xs" style={{ color: amber }}>TAKE A BREAK. DRINK WATER. EAT SOMETHING.</p>
    </div>
  );
}
