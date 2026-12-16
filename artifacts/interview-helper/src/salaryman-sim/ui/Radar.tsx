import { useRef, useState, type ReactNode } from "react";
import { useDevice } from "./device";

export type RadarPoi = { x: number; y: number; kind: "elevator" | "stairs" | "entrance" | "shop" | "service" | "office" | "vacant" | "machine"; label?: string };
export type RadarPerson = { x: number; y: number; hostile?: boolean; role?: string };

const COLOR: Record<RadarPoi["kind"], string> = {
  elevator: "#35ff6a", stairs: "#35ff6a", entrance: "#35ff6a",
  shop: "#ff3df2", service: "#00e5ff", office: "#ffb347", vacant: "#6b6b6b", machine: "#9a9a9a",
};

/**
 * A round proximity radar, white on black: you in the middle, people as dots (red when they are after you),
 * exits in green (elevators, stairs, the street doors), businesses by color with a short name.
 * Tap it to grow it: a wider ring of the floor plus the whole tower beside it.
 */
export function Radar({ heading = 0, px, py, pois, people, expanded, onToggle, tower, alwaysTower }: { heading?: number; px: number; py: number; pois: readonly RadarPoi[]; people: readonly RadarPerson[]; expanded: boolean; onToggle?: () => void; tower?: ReactNode; /** The building map stays beside the radar even when it is small. */ alwaysTower?: boolean }) {
  // phone: up under the terminal button, clear of the thumb stick; desktop: bottom left
  const phone = useDevice() === "phone";
  // starts with the building only; a tap on the corner switch cycles BUILDING → BOTH → RADAR
  const [mode, setMode] = useState<"tower" | "both" | "radar">("tower");
  const cycle = () => { setMode((m) => (m === "tower" ? "both" : m === "both" ? "radar" : "tower")); void onToggle; void alwaysTower; };
  const showRadar = mode !== "tower";
  const turnRef = useRef(heading);
  { let d = ((heading - turnRef.current) % 360 + 540) % 360 - 180; turnRef.current += d; }
  const turn = turnRef.current;
  const showTower = mode !== "radar";
  const size = expanded ? (phone ? 220 : 250) : phone ? 112 : 124;
  const range = expanded ? 110 : 40; // tiles from the center to the ring
  const r = size / 2 - 4;
  const s = r / range;
  const at = (x: number, y: number) => ({ cx: size / 2 + (x - px) * s, cy: size / 2 + (y - py) * s, inside: Math.hypot(x - px, y - py) <= range });
  const gold = "#ffb347";
  const frame = { background: "#000", border: `2px solid ${gold}`, boxShadow: "0 0 12px rgba(0,0,0,.8)" } as const;
  return (
    <div data-testid="panel-radar" data-ui-panel="" className={`pointer-events-auto absolute z-10 flex gap-2 ${phone ? "right-3 flex-row-reverse items-start" : "left-3 items-end"}`} style={phone ? { top: 64 } : { bottom: "calc(env(safe-area-inset-bottom, 0px) + 18px)" }}>
      {showTower && tower && (
        <div role="button" tabIndex={0} aria-label="Building map: tap to switch views" onClick={cycle} style={{ ...frame, borderRadius: 12, padding: "6px 10px", cursor: "pointer", height: size, boxSizing: "border-box", display: "flex", alignItems: "center", overflow: "hidden" }}>{tower}</div>
      )}
      {showRadar && (
        <div role="button" tabIndex={0} aria-label="Radar: tap to switch views" onClick={cycle} style={{ ...frame, width: size, height: size, boxSizing: "border-box", borderRadius: "50%", overflow: "hidden", cursor: "pointer" }}>
          <svg viewBox={`0 0 ${size} ${size}`} width={size - 4} height={size - 4} aria-hidden="true" style={{ display: "block" }}>
            <rect width={size} height={size} fill="#000" />
            <defs><clipPath id="radar-clip"><circle cx={size / 2} cy={size / 2} r={r} /></clipPath></defs>
            <g clipPath="url(#radar-clip)">
            {/* the map turns so the way you are going is always up */}
            <g style={{ transform: `rotate(${-turn}deg)`, transformOrigin: `${size / 2}px ${size / 2}px`, transition: "transform 0.35s ease-out" }}>
              {[0.33, 0.66].map((f) => <circle key={f} cx={size / 2} cy={size / 2} r={r * f} fill="none" stroke="rgba(255,179,71,.25)" />)}
              <path d={`M${size / 2} 4V${size - 4}M4 ${size / 2}H${size - 4}`} stroke="rgba(255,179,71,.15)" />
              {pois.map((p, i) => {
                const q = at(p.x, p.y);
                if (!q.inside) return null;
                const c = COLOR[p.kind];
                const exit = p.kind === "elevator" || p.kind === "stairs" || p.kind === "entrance";
                return (
                  <g key={i}>
                    {exit ? <rect x={q.cx - 2.5} y={q.cy - 2.5} width="5" height="5" fill={c} /> : p.kind === "machine" ? <circle cx={q.cx} cy={q.cy} r="1.2" fill={c} /> : <rect x={q.cx - 2} y={q.cy - 2} width="4" height="4" fill="none" stroke={c} strokeWidth="1.2" />}
                    {p.label && (expanded || exit) && <text x={q.cx + 4} y={q.cy + 3} fontSize={expanded ? 8 : 7} fill={c} fontFamily="ui-monospace, monospace">{p.label}</text>}
                  </g>
                );
              })}
              {people.map((p, i) => {
                const q = at(p.x, p.y);
                if (!q.inside) return null;
                return <circle key={i} cx={q.cx} cy={q.cy} r={p.hostile ? 2.6 : 1.8} fill={p.hostile ? "#ff3b4e" : p.role === "collector" ? "#ff3df2" : "#f4f4f4"} />;
              })}
            </g>
            </g>
            <path d={`M${size / 2} ${size / 2 - 7}L${size / 2 - 4} ${size / 2 + 4}L${size / 2 + 4} ${size / 2 + 4}Z`} fill={gold} />
            <circle cx={size / 2} cy={size / 2} r="3.2" fill={gold}><animate attributeName="r" values="3.2;4.4;3.2" dur="1.6s" repeatCount="indefinite" /></circle>
            <text x={size / 2 + Math.sin((-turn * Math.PI) / 180) * (r - 8)} y={size / 2 - Math.cos((-turn * Math.PI) / 180) * (r - 8) + 3} textAnchor="middle" fontSize="9" fill={gold} fontFamily="ui-monospace, monospace" style={{ transition: "all 0.35s ease-out" }}>N</text>
          </svg>
        </div>
      )}
    </div>
  );
}
