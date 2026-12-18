import { useEffect, useState } from "react";
import { perf } from "../settings";
import { useDevice } from "./device";

/** Frame-rate readout on a black chip, top right, left of the bell (back from the top center, where dialogue and news show: user, Dec 17) (off by default). Turned on and off in TERMINAL LINK, GRAPHICS. */
export function FpsMeter() {
  const [fps, setFps] = useState(0);
  const phone = useDevice() === "phone";
  useEffect(() => {
    const t = window.setInterval(() => setFps(perf.fps), 500);
    return () => window.clearInterval(t);
  }, []);
  const color = fps >= 50 ? "#9be38d" : fps >= 30 ? "#ffb347" : "#ff6b5a";
  return (
    <div data-testid="text-fps" className="pointer-events-none absolute z-20 flex items-center font-mono font-normal tracking-[0.2em]"
      // phones: its own row under the bell and TERMINAL LINK, clear of the status bar (user, Dec 18: "make room for the fps meter");
      // desktop: left of the bell
      style={{ color, background: "#000", border: "1px solid #ffb347", ...(phone ? { right: 12, top: 56, height: 22, padding: "0 6px", fontSize: 9 } : { right: 116, top: 28, height: 28, padding: "0 10px", fontSize: 10 }) }}>
      {fps} FPS
    </div>
  );
}
