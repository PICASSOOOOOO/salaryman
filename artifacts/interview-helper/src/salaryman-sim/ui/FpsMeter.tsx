import { useEffect, useState } from "react";
import { perf } from "../settings";

/** Small amber frame-rate readout, top left. Turned on and off in TERMINAL LINK, GRAPHICS. */
export function FpsMeter() {
  const [fps, setFps] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setFps(perf.fps), 500);
    return () => window.clearInterval(t);
  }, []);
  const color = fps >= 50 ? "#9be38d" : fps >= 30 ? "#ffb347" : "#ff6b5a";
  return (
    <div data-testid="text-fps" className="pointer-events-none absolute left-2 top-2 z-20 font-mono text-[11px] tracking-[0.2em]" style={{ color, textShadow: "0 0 4px #000, 0 0 2px #000", backgroundColor: "transparent" }}>
      {fps} FPS
    </div>
  );
}
