import type { CSSProperties } from "react";

/** Direction of the world's compass points on screen, given the quarter-turn view. North is up at 0; each turn spins the world. */
const WORLD_ANGLE = { n: 0, e: 90, s: 180, w: 270 } as const;

/**
 * A small compass beside the map: the letters turn with the camera, and the amber needle points the way
 * the player is facing. Black, bordered, monospace, like the rest of the sim's HUD.
 */
export function Compass({ viewQuarter, facing, className = "" }: { viewQuarter: number; facing?: "n" | "s" | "e" | "w"; className?: string }) {
  const spin = -(((viewQuarter % 4) + 4) % 4) * 90;
  const place = (deg: number): CSSProperties => ({ position: "absolute", left: "50%", top: "50%", transform: `translate(-50%,-50%) rotate(${deg + spin}deg) translateY(-19px) rotate(${-(deg + spin)}deg)` });
  const needle = facing ? WORLD_ANGLE[facing] + spin : 0;
  return (
    <div
      data-ui-panel=""
      aria-hidden="true"
      className={`pointer-events-none relative h-[54px] w-[54px] rounded-full ${className}`}
      style={{ backgroundColor: "#000", border: "1px solid #3b3b3b", fontFamily: "ui-monospace, monospace" }}
    >
      {(["n", "e", "s", "w"] as const).map((k) => (
        <span key={k} style={{ ...place(WORLD_ANGLE[k]), color: k === "n" ? "#ff3df2" : "#9ad", fontSize: 11, fontWeight: 700 }}>{k.toUpperCase()}</span>
      ))}
      <span style={{ position: "absolute", left: "50%", top: "50%", width: 2, height: 15, marginLeft: -1, marginTop: -15, background: "#ffb000", transformOrigin: "50% 100%", transform: `rotate(${needle}deg)` }} />
      <span style={{ position: "absolute", left: "50%", top: "50%", width: 5, height: 5, marginLeft: -2.5, marginTop: -2.5, borderRadius: 5, background: "#ffb000" }} />
    </div>
  );
}
