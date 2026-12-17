import { useEffect, useState } from "react";
import { perf } from "../settings";

/** Frame-rate readout on a black chip, top right, left of the bell (back from the top center, where dialogue and news show: user, Dec 17) (off by default). Turned on and off in TERMINAL LINK, GRAPHICS. */
export function FpsMeter() {
  const [fps, setFps] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setFps(perf.fps), 500);
    return () => window.clearInterval(t);
  }, []);
  const color = fps >= 50 ? "#9be38d" : fps >= 30 ? "#ffb347" : "#ff6b5a";
  return (
    <div data-testid="text-fps" className="pointer-events-none absolute top-4 z-20 flex h-7 items-center px-2.5 font-mono text-[10px] font-normal tracking-[0.2em] sm:top-[28px]" style={{ right: 116, color, background: "#000", border: "1px solid #ffb347" }}>
      {fps} FPS
    </div>
  );
}
