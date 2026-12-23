import { useMemo, useRef, useState, type ReactNode } from "react";
import { useDevice } from "./device";

export type RadarPoi = { x: number; y: number; kind: "elevator" | "stairs" | "entrance" | "shop" | "service" | "office" | "vacant" | "machine" | "waypoint" | "bed" | "clinic" | "hostel" | "restroom" | "water" | "suite" | "radio" | "scooter"; label?: string; mine?: boolean; /** a radio that is playing */ on?: boolean };
export type RadarPerson = { x: number; y: number; hostile?: boolean; role?: string };

const COLOR: Record<RadarPoi["kind"], string> = {
  elevator: "#35ff6a", stairs: "#35ff6a", entrance: "#35ff6a",
  shop: "#ff3df2", service: "#00e5ff", office: "#ffb347", vacant: "#6b6b6b", machine: "#9a9a9a", waypoint: "#ff3df2", bed: "#ffb347", clinic: "#7dffb0", hostel: "#ffd27a", restroom: "#9adfff", water: "#3ec8ff", suite: "#ffd700", radio: "#ff9de6", scooter: "#7ad6c0",
};

/**
 * A round proximity radar, white on black: you in the middle, people as dots (red when they are after you),
 * exits in green (elevators, stairs, the street doors), businesses by color with a short name.
 * Tap it to grow it: a wider ring of the floor plus the whole tower beside it.
 */
export function Radar({ rows, heading = 0, px, py, pois, people, expanded, onToggle, tower, alwaysTower }: { rows?: readonly string[]; heading?: number; px: number; py: number; pois: readonly RadarPoi[]; people: readonly RadarPerson[]; expanded: boolean; onToggle?: () => void; tower?: ReactNode; /** The building map stays beside the radar even when it is small. */ alwaysTower?: boolean }) {
  // bottom left on every device (user, Dec 18: "maps bottom left"); the stick and wheel own the bottom right
  const phone = useDevice() === "phone";
  // starts with the building only; a tap on the corner switch cycles BUILDING → BOTH → RADAR
  const [mode, setMode] = useState<"tower" | "both" | "radar">(phone ? "radar" : "both"); // phones start with the radar alone so the corner stays clear (tap it for the tower)
  const cycle = () => { setMode((m) => (m === "tower" ? "both" : m === "both" ? "radar" : "tower")); void onToggle; void alwaysTower; };
  const showRadar = mode !== "tower";
  const turnRef = useRef(heading);
  { let d = ((heading - turnRef.current) % 360 + 540) % 360 - 180; turnRef.current += d; }
  const turn = turnRef.current;
  const showTower = mode !== "radar";
  const size = expanded && !phone ? 250 : phone ? 112 : 124; // phones keep the radar small; the building map stacks above it
  // tap the radar to switch between two zooms: close (the rooms around you) and wide (most of the floor)
  const [wide, setWide] = useState(false);
  const range = expanded ? 110 : wide ? 90 : 34; // tiles from the center to the ring
  const plan = useMemo(() => planImage(rows), [rows]);
  const lens = useMemo(() => lensMap(size), [size]);
  const r = size / 2 - 4;
  const s = r / range;
  const at = (x: number, y: number) => ({ cx: size / 2 + (x - px) * s, cy: size / 2 + (y - py) * s, inside: Math.hypot(x - px, y - py) <= range });
  const gold = "#ffb347";
  const frame = { background: "#000", border: `2px solid ${gold}`, boxShadow: "0 0 12px rgba(0,0,0,.8)" } as const;
  return (
    <div data-testid="panel-radar" data-ui-panel="" className="pointer-events-auto absolute left-3 z-10 flex items-end gap-2" style={{ bottom: "calc(env(safe-area-inset-bottom, 0px) + 18px)", ...(phone ? { flexDirection: "column", alignItems: "flex-start" } : {}) }}>
      {showTower && tower && (
        <div role="button" tabIndex={0} aria-label="Building map: tap to switch views" onClick={cycle} style={{ ...frame, borderRadius: 12, padding: "6px 10px", cursor: "pointer", height: phone ? 200 : size, boxSizing: "border-box", display: "flex", alignItems: "center", overflow: "hidden" }}>{tower}</div>
      )}
      {showRadar && (
        <div role="button" tabIndex={0} aria-label="Floor plan: tap to zoom" onClick={() => { if (!phone) { setWide((v) => !v); return; } /* phones: close → wide → building map above → close (user, Dec 19: "no vertical building map option on mobile") */ if (mode === "radar" && !wide) setWide(true); else if (mode === "radar") { setWide(false); setMode("both"); } else setMode("radar"); }} style={{ ...frame, width: size, height: size, boxSizing: "border-box", borderRadius: "50%", overflow: "hidden", cursor: "pointer" }}>
          <svg viewBox={`0 0 ${size} ${size}`} width={size - 4} height={size - 4} aria-hidden="true" style={{ display: "block" }}>
            <rect width={size} height={size} fill="#000" />
            <defs>
              <clipPath id="radar-clip"><circle cx={size / 2} cy={size / 2} r={r} /></clipPath>
              {/* glass: the plan bends near the rim like looking through a lens */}
              <filter id="radar-lens" x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
                <feImage href={lens} result="map" x="0" y="0" width={size} height={size} preserveAspectRatio="none" />
                <feDisplacementMap in="SourceGraphic" in2="map" scale={size * 0.1} xChannelSelector="R" yChannelSelector="G" />
              </filter>
              <radialGradient id="radar-glass" cx="38%" cy="32%" r="75%">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
                <stop offset="45%" stopColor="#ffffff" stopOpacity="0.03" />
                <stop offset="85%" stopColor="#9ad8ff" stopOpacity="0.06" />
                <stop offset="100%" stopColor="#ffffff" stopOpacity="0.22" />
              </radialGradient>
            </defs>
            <g clipPath="url(#radar-clip)">
            <g filter="url(#radar-lens)">
            {/* the map turns so the way you are going is always up */}
            <g style={{ transform: `rotate(${-turn}deg)`, transformOrigin: `${size / 2}px ${size / 2}px`, transition: "transform 0.35s ease-out" }}>
              {plan && rows && <image href={plan} x={size / 2 - px * s} y={size / 2 - py * s} width={rows[0].length * s} height={rows.length * s} preserveAspectRatio="none"  />}
              {[0.33, 0.66].map((f) => <circle key={f} cx={size / 2} cy={size / 2} r={r * f} fill="none" stroke="rgba(255,179,71,.25)" />)}
              <path d={`M${size / 2} 4V${size - 4}M4 ${size / 2}H${size - 4}`} stroke="rgba(255,179,71,.15)" />
              {pois.map((p, i) => {
                const q0 = at(p.x, p.y);
                // places that bring your energy back: your bed, the clinic and the hostel are always shown (pinned to the
                // rim when far off); restrooms and water show when near. Letters stay upright as the map turns.
                if (p.kind === "bed" || p.kind === "clinic" || p.kind === "hostel" || p.kind === "restroom" || p.kind === "water" || p.kind === "suite" || p.kind === "radio" || p.kind === "scooter") {
                  // your own suite is always marked too (user, Dec 17: "my real estate should be waypoints regardless")
                  const pinned = p.kind === "bed" || p.kind === "clinic" || p.kind === "hostel" || p.kind === "suite" || p.kind === "scooter" || (p.kind === "radio" && !!p.mine);
                  if (!pinned && !q0.inside) return null;
                  const dx = q0.cx - size / 2, dy = q0.cy - size / 2, d = Math.hypot(dx, dy) || 1;
                  const lim = r - 8, k = pinned && d > lim ? lim / d : 1;
                  const wx = size / 2 + dx * k, wy = size / 2 + dy * k;
                  const c = COLOR[p.kind];
                  const glyph = p.kind === "scooter" ? "V" : p.kind === "radio" ? "♪" : p.kind === "suite" ? "★" : p.kind === "bed" ? "B" : p.kind === "clinic" ? "+" : p.kind === "hostel" ? "H" : p.kind === "restroom" ? "WC" : "~";
                  return (
                    <g key={i} transform={`rotate(${turn} ${wx} ${wy})`}>
                      {p.kind === "radio" && p.mine && p.on && <circle cx={wx} cy={wy} r="9" fill="none" stroke={c} strokeWidth="1.2"><animate attributeName="r" values="9;15" dur="1.4s" repeatCount="indefinite" /><animate attributeName="opacity" values="0.9;0" dur="1.4s" repeatCount="indefinite" /></circle>}
                      <circle cx={wx} cy={wy} r={p.kind === "water" ? 3.2 : p.kind === "radio" && p.mine ? 9 : 6} fill={p.kind === "radio" && p.mine && p.on ? c : "#000"} stroke={c} strokeWidth="1.4" />
                      {p.kind !== "water" && <text x={wx} y={wy + (p.kind === "radio" && p.mine ? 4.4 : 2.8)} textAnchor="middle" fontSize={glyph.length > 1 ? 5.5 : p.kind === "radio" && p.mine ? 13 : 8} fill={p.kind === "radio" && p.mine && p.on ? "#000" : c} fontFamily="ui-monospace, monospace" fontWeight="bold">{glyph}</text>}
                    </g>
                  );
                }
                if (p.kind === "waypoint") {
                  // a waypoint is always shown: inside the ring where it is, or pinned to the rim pointing at it
                  const dx = q0.cx - size / 2, dy = q0.cy - size / 2, d = Math.hypot(dx, dy) || 1;
                  const lim = r - 7, k = d > lim ? lim / d : 1;
                  const wx = size / 2 + dx * k, wy = size / 2 + dy * k;
                  return <g key={i}><circle cx={wx} cy={wy} r="5" fill="none" stroke="#ff3df2" strokeWidth="2" /><circle cx={wx} cy={wy} r="1.8" fill="#ff3df2" /></g>;
                }
                const q = q0;
                if (!q.inside) return null;
                // the plan itself shows the rooms; only exits keep a marker
                if (!(p.kind === "elevator" || p.kind === "stairs" || p.kind === "entrance")) return null;
                const c = COLOR[p.kind];
                const exit = p.kind === "elevator" || p.kind === "stairs" || p.kind === "entrance";
                return (
                  <g key={i}>
                    {exit ? <rect x={q.cx - 2.5} y={q.cy - 2.5} width="5" height="5" fill={c} /> : null}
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
            </g>
            <circle cx={size / 2} cy={size / 2} r={r} fill="url(#radar-glass)" pointerEvents="none" />
            <path d={`M${size / 2} ${size / 2 - 7}L${size / 2 - 4} ${size / 2 + 4}L${size / 2 + 4} ${size / 2 + 4}Z`} fill={gold} />
            <circle cx={size / 2} cy={size / 2} r="3.2" fill={gold}><animate attributeName="r" values="3.2;4.4;3.2" dur="1.6s" repeatCount="indefinite" /></circle>
            <text x={size / 2 + Math.sin((-turn * Math.PI) / 180) * (r - 8)} y={size / 2 - Math.cos((-turn * Math.PI) / 180) * (r - 8) + 3} textAnchor="middle" fontSize="9" fill={gold} fontFamily="ui-monospace, monospace" style={{ transition: "all 0.35s ease-out" }}>N</text>
          </svg>
        </div>
      )}
    </div>
  );
}

/** The floor plan as a small image: walls light, doors cyan, open floor dark. Made once per floor. */
function planImage(rows?: readonly string[]): string | null {
  if (!rows || !rows.length || typeof document === "undefined") return null;
  const w = rows[0].length, h = rows.length;
  // drawn big (8 px a tile) so the lines stay crisp on high-resolution screens
  const S = 8;
  const cv = document.createElement("canvas"); cv.width = w * S; cv.height = h * S;
  const c = cv.getContext("2d");
  if (!c) return null;
  c.fillStyle = "#12141c"; c.fillRect(0, 0, w * S, h * S);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const ch = rows[y][x];
    if (ch === "#") { c.fillStyle = "#d6be8c"; c.fillRect(x * S + S * 0.3, y * S + S * 0.3, S * 0.4, S * 0.4);
      if (rows[y][x + 1] === "#") c.fillRect(x * S + S * 0.3, y * S + S * 0.3, S, S * 0.4);
      if (rows[y + 1]?.[x] === "#") c.fillRect(x * S + S * 0.3, y * S + S * 0.3, S * 0.4, S); }
    else if (ch === "+") { c.fillStyle = "#3ec8ff"; c.fillRect(x * S + S * 0.2, y * S + S * 0.2, S * 0.6, S * 0.6); }
  }
  return cv.toDataURL();
}

/** A lens map for the glass: no shift in the middle, a growing pull toward the center near the rim. */
function lensMap(size: number): string {
  if (typeof document === "undefined") return "";
  const n = 256;
  const cv = document.createElement("canvas"); cv.width = n; cv.height = n;
  const c = cv.getContext("2d");
  if (!c) return "";
  const img = c.createImageData(n, n);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (x + 0.5) / n * 2 - 1, dy = (y + 0.5) / n * 2 - 1;
    const d = Math.min(1, Math.hypot(dx, dy));
    const k = Math.pow(Math.max(0, d - 0.86) / 0.14, 2); // only a thin ring at the very edge bends
    const i = (y * n + x) * 4;
    img.data[i] = Math.round(128 - dx * k * 127);
    img.data[i + 1] = Math.round(128 - dy * k * 127);
    img.data[i + 2] = 128; img.data[i + 3] = 255;
  }
  c.putImageData(img, 0, 0);
  void size;
  return cv.toDataURL();
}
