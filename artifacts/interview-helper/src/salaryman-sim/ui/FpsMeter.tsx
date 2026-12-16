import { useEffect, useState } from "react";
import { perf } from "../settings";

/** Frame-rate readout on a black chip, top right beside the terminal button (off by default). Turned on and off in TERMINAL LINK, GRAPHICS. */
export function FpsMeter() {
  const [fps, setFps] = useState(0);
  useEffect(() => {
    const t = window.setInterval(() => setFps(perf.fps), 500);
    return () => window.clearInterval(t);
  }, []);
  const color = fps >= 50 ? "#9be38d" : fps >= 30 ? "#ffb347" : "#ff6b5a";
  return (
    <div data-testid="text-fps" className="pointer-events-none absolute right-16 top-4 z-20 px-2 py-1 font-mono text-[13px] font-semibold tracking-[0.15em] sm:right-20" style={{ color, background: "#000", border: "1px solid #6b5433" }}>
      {fps} FPS
    </div>
  );
}
