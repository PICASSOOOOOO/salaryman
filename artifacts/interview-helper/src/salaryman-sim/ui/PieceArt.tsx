import { memo } from "react";
import { propHalfWidth } from "../engine/world";
import { catalogItem } from "../data/build";
/**
 * Every piece from above in the game's own pixel art (user, Dec 23: "stylize it according to our art style notes"): one shared
 * palette, sixteen pixels to a tile, warm wood and brass, crimson and velvet, a cool shadow. Drawn facing south, then turned.
 */
type Px = readonly [number, number, number, number, string];
const O = "#8a5a34", OD = "#5e3a20", OL = "#a97644", BR = "#d8a848", INK = "#1a1420", CR = "#e9dcc0", ST = "#8d98a4", SD = "#4c5560", SL = "#b9c3cc", RED = "#8c2436", RD = "#5c1624", RL = "#b03a4c", GR = "#2f6a4c", LEAF = "#4f9a55", LL = "#7cc46a";
const desk = (screen?: string, body = "#d8cfb8"): Px[] => [[-22, -7, 44, 14, OD], [-21, -7, 42, 12, O], [-21, -7, 42, 2, OL], [-8, -3, 16, 7, GR], [-18, -5, 5, 6, CR], [-17, -3, 3, 1, "#a89a80"], [14, -5, 5, 4, INK], [15, -4, 3, 1, BR], ...(screen ? ([[-6, -7, 12, 5, body], [-5, -3, 10, 2, screen], [-4, 0, 8, 2, "#c8bfa8"]] as Px[]) : ([[-12, -6, 3, 3, LL]] as Px[]))];
const cabinet = (body: string, top: string, front: string, w = 14, d = 12): Px[] => [[-w / 2, -d / 2, w, d, body], [-w / 2, -d / 2, w, 2, top], [-w / 2 + 1, d / 2 - 3, w - 2, 3, front]];
const ART: Record<string, Px[]> = {
  desk: desk(), deskterm: desk("#7dff9a"), deskamber: desk("#ffc060", "#3a3430"), deskcyan: desk("#8ff6ff", "#22262c"), deskatomic: desk("#c4ff8f", "#6a7450"), deskblack: desk("#ff6060", "#18181c"),
  chair: [[-5, -4, 10, 9, INK], [-4, -3, 8, 7, "#3c4660"], [-4, -5, 8, 3, "#56648a"]], stool: [[-4, -4, 8, 8, OD], [-3, -3, 6, 6, RED], [-2, -2, 2, 2, RL]],
  sofa: [[-23, -7, 46, 14, RD], [-23, -7, 46, 4, RED], [-23, -7, 4, 14, RED], [19, -7, 4, 14, RED], [-18, -2, 17, 8, RL], [1, -2, 17, 8, RL], [-18, -2, 17, 1, "#cf5a68"], [1, -2, 17, 1, "#cf5a68"], [-22, 5, 2, 2, BR], [20, 5, 2, 2, BR]],
  table: [[-7, -6, 14, 12, OD], [-6, -6, 12, 10, OL], [-6, -6, 12, 1, "#c79a5c"], [-3, -3, 4, 4, CR]], bar: [[-8, -7, 16, 14, OD], [-8, -7, 16, 6, OL], [-8, -1, 16, 1, BR], [-5, -5, 2, 2, LL], [2, -5, 2, 2, "#d07a3a"]],
  chess: [[-6, -6, 12, 12, OD], [-5, -5, 10, 10, "#c9a878"], [-5, -5, 5, 5, "#6d4a30"], [0, 0, 5, 5, "#6d4a30"], [-3, 2, 2, 2, "#e8d3a4"], [2, -4, 2, 2, "#7a1f30"]],
  pooltable: [[-8, -8, 16, 16, OD], [-7, -6, 14, 12, "#2e7a4c"], [-3, -1, 2, 2, CR], [2, 1, 2, 2, "#d0453a"]], plant: [[-4, 0, 8, 6, "#a8562e"], [-7, -5, 6, 6, LEAF], [1, -6, 6, 6, LEAF], [-3, -8, 6, 8, LL], [-5, 0, 4, 3, "#3a7a44"], [3, -1, 4, 3, "#3a7a44"]],
  lamp: [[-4, -4, 8, 8, "#f0c070"], [-3, -3, 6, 6, "#ffe6ac"], [-1, -1, 2, 2, "#fffbe8"]], cooler: [[-4, -5, 8, 10, "#c4d2da"], [-3, -4, 6, 6, "#4aa8d8"], [-2, -3, 2, 2, "#a8e0f4"]],
  tv: [[-8, -6, 16, 12, OD], [-7, -6, 14, 7, O], [-7, 2, 14, 3, "#6ab8ff"], [-4, 2, 4, 1, "#d8f0ff"]], radio: [[-6, -4, 12, 8, OD], [-5, -3, 10, 4, O], [-5, 2, 10, 2, BR]], stereo: [[-8, -5, 16, 10, INK], [-7, -2, 4, 6, SD], [3, -2, 4, 6, SD], [-2, 1, 4, 3, "#ffb347"]],
  atm: [...cabinet("#1e2c50", "#33477a", BR), [-4, -2, 8, 4, "#a8d8ec"]], vending: [...cabinet("#5c1624", RED, "#ffdca6"), [-5, -2, 3, 3, "#d8a848"], [-1, -2, 3, 3, "#4aa8d8"], [3, -2, 2, 3, LL]], payphone: [...cabinet(SD, ST, "#ffdca6", 12, 10), [-3, -2, 6, 3, INK]],
  safesm: [[-5, -5, 10, 10, SD], [-4, -4, 8, 7, ST], [-1, 3, 3, 2, BR]], safe: [[-7, -6, 14, 13, "#2a2e34"], [-6, -5, 12, 9, "#4a525c"], [-3, 4, 4, 3, BR], [3, 4, 1, 3, BR]], safebig: [[-8, -7, 16, 15, "#24302a"], [-7, -6, 14, 10, "#3f5148"], [-6, 4, 12, 3, "#5d766a"], [-3, 4, 5, 4, BR], [-7, -6, 14, 1, BR]],
  locker: [[-8, -5, 16, 10, "#3a5260"], [-8, -5, 5, 10, "#567888"], [-2, -5, 5, 10, "#567888"], [4, -5, 4, 10, "#567888"], [-8, 4, 16, 1, SL]], closet: [[-8, -6, 16, 12, OD], [-7, -5, 14, 8, O], [0, 3, 1, 3, INK], [-3, 4, 2, 1, BR], [2, 4, 2, 1, BR]],
  arcade: [...cabinet("#2a1a4a", "#4a2e7a", "#8ff6ff", 12, 13), [-5, -6, 10, 2, "#ff5ac8"]], copier: [[-7, -6, 14, 12, "#a8a08c"], [-7, -6, 14, 8, "#d8d0ba"], [-5, -4, 8, 4, "#9ad0dc"], [-5, 3, 10, 3, CR]], fax: [[-5, -4, 10, 8, "#8a8678"], [-4, -3, 8, 4, "#bab4a0"], [-3, 2, 6, 4, CR]],
  console: [[-8, -7, 16, 14, SD], [-7, -6, 6, 6, INK], [1, -6, 6, 6, INK], [-5, -4, 2, 2, SL], [3, -4, 2, 2, SL], [-7, 1, 14, 2, "#ff7a3a"], [-2, 3, 5, 3, "#7dff9a"]],
  workbench: [[-8, -6, 16, 12, OD], [-7, -6, 14, 9, OL], [-5, -4, 6, 2, ST], [2, -4, 2, 6, "#c0392b"]], packer: [[-8, -6, 16, 12, SD], [-7, -5, 14, 8, "#c8a060"], [-1, -5, 2, 8, "#8a6a38"]], conveyor: [[-8, -5, 16, 10, SD], [-8, -3, 16, 6, INK], [-6, -3, 1, 6, ST], [-2, -3, 1, 6, ST], [2, -3, 1, 6, ST], [6, -3, 1, 6, ST]], drillpress: [[-5, -6, 10, 12, SD], [-3, -5, 6, 7, "#e08a2a"], [-1, 3, 2, 3, SL]], lathe: [[-8, -5, 16, 10, SD], [-8, -4, 5, 7, "#c0602a"], [-3, -1, 9, 2, SL], [5, -3, 3, 5, "#c0602a"]],
  wall: [[-8, -3, 16, 6, "#241c28"], [-8, -2, 16, 4, "#7fa4b4"], [-8, -2, 16, 1, "#c4e0e8"], [-8, -3, 1, 6, "#3a2a22"]], door: [[-8, -3, 16, 6, "#3a2a22"], [-7, -1, 14, 2, "#9be8b8"], [3, -2, 2, 4, BR]],
};
for (const [t, d] of [["terminal", "deskterm"], ["termamber", "deskamber"], ["termcyan", "deskcyan"], ["termatomic", "deskatomic"], ["termblack", "deskblack"]] as const) ART[t] = ART[d].slice(-3).map(([x, y, w, h, c]) => [x, y + 3, w, h, c] as Px);
const SPIN = { s: 0, w: 90, n: 180, e: 270 } as const;
/** Rugs at their real size, so the plan shows what they cover. */
function rug(w: number, h: number): Px[] {
  const W = w * 16, H = h * 16, o: Px[] = [[-W / 2, -H / 2, W, H, CR], [-W / 2 + 2, -H / 2, W - 4, H, RD], [-W / 2 + 4, -H / 2 + 2, W - 8, H - 4, BR], [-W / 2 + 5, -H / 2 + 3, W - 10, H - 6, RED], [-W / 2 + 9, -H / 2 + 7, W - 18, H - 14, "#74202e"]];
  for (let k = 0; k < 5; k++) { const a = (W * 0.24) * (1 - k / 5), b = (H * 0.3) * ((k + 1) / 5); o.push([-a, -b, a * 2, b * 2, k % 2 ? BR : RL]); }
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) o.push([sx * (W / 2 - 14) - 3, sy * (H / 2 - 12) - 3, 6, 6, BR]);
  return o;
}
export const PieceArt = memo(function PieceArt({ type, x, y, face, shadow = true }: { type: string; x: number; y: number; face?: "n" | "s" | "e" | "w"; shadow?: boolean }) {
  const up = type === "wallv" || type === "doorv", base = up ? type.slice(0, -1) : type, sprite = catalogItem(type)?.sprite ?? "";
  const m = /^rug-\w+-(\d+)x(\d+)$/.exec(sprite), art = m ? rug(Number(m[1]), Number(m[2])) : ART[base] ?? cabinet(SD, ST, SL);
  const deg = up ? 90 : SPIN[face ?? (type === "sofa" ? "n" : "s")], hw = propHalfWidth(sprite);
  return (
    <g transform={`translate(${x + 0.5} ${y + 0.5}) scale(0.0625)`} shapeRendering="crispEdges" pointerEvents="none">
      {shadow && !m && <rect x={(deg % 180 ? -7 : -7 - hw * 16) + 2} y={(deg % 180 ? -7 - hw * 16 : -5) + 3} width={deg % 180 ? 15 : 15 + hw * 32} height={deg % 180 ? 14 + hw * 32 : 13} fill="#0c0a1c" opacity={0.42} />}
      <g transform={`rotate(${deg})`}>{art.map(([a, b, w, h, c], i) => <rect key={i} x={a} y={b} width={w} height={h} fill={c} />)}</g>
    </g>
  );
});
/** The floor under it: warm boards, pools of light where lamps and machines stand, cool shade toward the walls. */
export function RoomFloor({ id, x0, y0, x1, y1, lit = [] }: { id: string; x0: number; y0: number; x1: number; y1: number; lit?: ReadonlyArray<{ type: string; x: number; y: number }> }) {
  const w = x1 - x0 + 1, h = y1 - y0 + 1;
  return (
    <>
      <defs>
        <pattern id={`${id}-b`} width={4} height={2} patternUnits="userSpaceOnUse" x={x0} y={y0} shapeRendering="crispEdges">
          <rect width={4} height={2} fill="#6d4a35" />
          <rect width={4} height={1} fill="#77523a" /><rect x={2} y={1} width={2} height={1} fill="#73503a" /><rect x={1.4} width={1.2} height={0.5} fill="#7f593f" /><rect x={0.3} y={1.4} width={1} height={0.3} fill="#664430" />
          <rect y={0} width={4} height={0.07} fill="#4a3026" /><rect y={1} width={4} height={0.07} fill="#4a3026" /><rect x={0} width={0.07} height={1} fill="#4a3026" /><rect x={2} y={1} width={0.07} height={1} fill="#4a3026" />
        </pattern>
        <radialGradient id={`${id}-l`}><stop offset="0" stopColor="#ffd79a" stopOpacity="0.62" /><stop offset="0.5" stopColor="#ffb25a" stopOpacity="0.2" /><stop offset="1" stopColor="#ff9a3a" stopOpacity="0" /></radialGradient>
        <radialGradient id={`${id}-v`} cx="0.5" cy="0.5" r="0.72"><stop offset="0.45" stopColor="#14122c" stopOpacity="0" /><stop offset="1" stopColor="#14122c" stopOpacity="0.6" /></radialGradient>
      </defs>
      <rect x={x0 - 0.7} y={y0 - 0.7} width={w + 1.4} height={h + 1.4} fill="#1c1626" /><rect x={x0 - 0.45} y={y0 - 0.45} width={w + 0.9} height={h + 0.9} fill="#8a6a42" />
      <rect x={x0} y={y0} width={w} height={h} fill={`url(#${id}-b)`} />
      <rect x={x0} y={y0} width={w} height={h} fill={`url(#${id}-v)`} />
      <svg x={x0} y={y0} width={w} height={h} viewBox={`${x0} ${y0} ${w} ${h}`}>{lit.filter((p) => /^(lamp|atm|vending|tv|payphone|arcade|console|desk.)/.test(p.type)).map((p, i) => <circle key={i} cx={p.x + 0.5} cy={p.y + 0.5} r={p.type === "lamp" ? 5 : 2.6} fill={`url(#${id}-l)`} />)}</svg>
    </>
  );
}
