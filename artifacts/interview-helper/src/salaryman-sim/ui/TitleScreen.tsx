import { useEffect, useRef, useState, type CSSProperties } from "react";
import { drawTitle, paintTitle, type TitleArt } from "./title-art";
import { loadSave } from "../data/save";
import { sfx } from "../audio/sfx";

/** How long the picture stays at least, so the sign can strike; and how long walking in takes. */
const LINGER = 2600;
export const WALK_IN = 1100;
/** When the picture first came up, so it carries on, sign lit, if the welcome takes over from it. */
let openedAt: number | null = null;
const calm = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Shadow Tower from the street. `leaving` opens the doors and takes you through them, into black. */
export function TowerPicture({ leaving }: { leaving: boolean }) {
  const cv = useRef<HTMLCanvasElement | null>(null), leftAt = useRef<number | null>(null), [at, setAt] = useState("50% 80%"), [still] = useState(calm);
  if (leaving && leftAt.current === null) leftAt.current = performance.now();
  useEffect(() => {
    const c = cv.current, g = c?.getContext("2d"); if (!c || !g) return;
    openedAt ??= performance.now();
    let art: TitleArt | null = null, raf = 0;
    const fit = () => { const b = c.parentElement!.getBoundingClientRect(); if (!b.width || !b.height) return; art = paintTitle(b.width, b.height, new Date().getHours()); c.width = art.w; c.height = art.h; setAt(`${((art.door.x + art.door.w / 2) / art.w) * 100}% ${((art.door.y + art.door.h * 0.6) / art.h) * 100}%`); };
    fit(); window.addEventListener("resize", fit);
    const loop = (now: number) => { raf = requestAnimationFrame(loop); if (!art) return; const l = leftAt.current; g.imageSmoothingEnabled = false; drawTitle(g, art, still ? 9.5 : (now - openedAt!) / 1000, l === null ? 0 : Math.min(1, (now - l) / 450)); };
    raf = requestAnimationFrame(loop);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", fit); };
  }, [still]);
  const style: CSSProperties = { width: "100%", height: "100%", display: "block", imageRendering: "pixelated", transformOrigin: at, transform: leaving && !still ? "scale(3.4)" : "none", transition: `transform ${WALK_IN}ms cubic-bezier(.6,0,.9,.5)` };
  return <div aria-hidden="true" className="absolute inset-0 overflow-hidden bg-black"><canvas ref={cv} style={style} /></div>;
}

/**
 * The opening picture. It is never a gate: it stands where the loading screen was, and as soon as the tower behind it is ready
 * the doors open and you go in. A tap or a key goes in right away. A newcomer stays on the street, where the welcome takes over.
 */
export function TitleScreen({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const done = useRef(onDone), hurry = useRef(false), came = useRef(performance.now());
  done.current = onDone;
  const [going, setGoing] = useState(false), [slow, setSlow] = useState(false), [newcomer, setNewcomer] = useState(false);
  useEffect(() => { const t = window.setTimeout(() => setSlow(true), 3500); return () => window.clearTimeout(t); }, []);
  useEffect(() => {
    if (!ready) return;
    const fresh = !loadSave(); setNewcomer(fresh);
    // wait for the tower behind to have drawn itself, then for the sign
    let end = 0; const start = performance.now();
    const t = window.setInterval(() => {
      const now = performance.now();
      if (now - start < 250 || (!hurry.current && now - came.current < LINGER)) return;
      window.clearInterval(t);
      if (fresh) { done.current(); return; }
      setGoing(true); end = window.setTimeout(() => done.current(), WALK_IN);
    }, 60);
    return () => { window.clearInterval(t); window.clearTimeout(end); };
  }, [ready]);
  useEffect(() => {
    const go = (e: Event) => { hurry.current = true; e.stopPropagation(); sfx.unlock(); };
    window.addEventListener("keydown", go, true); return () => window.removeEventListener("keydown", go, true);
  }, []);
  return (
    <div data-testid="title-screen" aria-label="SALARYMAN" onPointerDown={(e) => { e.stopPropagation(); hurry.current = true; sfx.unlock(); }}
      className="salaryman-sim fixed inset-0 z-[80] overflow-hidden bg-black font-mono" style={{ opacity: going ? 0 : 1, transition: `opacity ${WALK_IN * 0.55}ms ease-in ${WALK_IN * 0.45}ms`, touchAction: "none" }}>
      <TowerPicture leaving={going} />
      {slow && !going && !newcomer && <div style={{ position: "absolute", left: 0, right: 0, textAlign: "center", fontSize: 11, letterSpacing: "0.3em", color: "#ffcf7a", bottom: "calc(env(safe-area-inset-bottom) + 14px)", textShadow: "0 1px 0 #000, 0 0 8px #000" }}>LOADING YOUR SAVE…</div>}
    </div>
  );
}
