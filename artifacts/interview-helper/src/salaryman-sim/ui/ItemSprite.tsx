/**
 * Pixel-art pictures of the things you carry (user, Dec 22, the "Probably Stolen" clip: guns, weapons and items
 * rendered, not icons). Each sprite is a little bitmap in a shared palette, drawn as crisp SVG squares so it stays
 * sharp at any size and costs nothing to load.
 */
import React from "react";

const P: Record<string, string> = {
  k: "#14151b", d: "#2b2e38", g: "#5a5f6a", G: "#8d939e", w: "#d6dbe2",
  b: "#5b3a22", B: "#8a5a32", t: "#c89b5a", T: "#e4c28a",
  r: "#a3271d", R: "#d8463a", y: "#c9922e", Y: "#f2cf5b",
  c: "#2a8fb8", C: "#7fd8ff", l: "#3d9c5e", L: "#8ff0b0",
  s: "#efe6d2", S: "#b8ab92", o: "#e07a2a", m: "#b04fa8", n: "#3a3a46",
};

const ART: Record<string, string[]> = {
  pistol: [
    "..................",
    ".kkkkkkkkkkkkkkkk.",
    ".kwGGGGGGGGGGGGGkk",
    ".kGgggggggggggggk.",
    ".kkkkkkkgdddkkkkk.",
    "......kgdk.dk.....",
    "......kbBBkkk.....",
    ".....kbBBbk.......",
    ".....kbBbbk.......",
    "....kbBbbk........",
    "....kbbbbk........",
    "....kkkkk.........",
  ],
  knife: [
    "....................",
    "kkkkk...............",
    "kbBBbkkkkkkkkkkkkk..",
    "kbBBbkGwwwwwwwwwwwk.",
    "kbbbbkGGGGGGGGGGGk..",
    "kkkkk.kkkkkkkkkkk...",
  ],
  bat: [
    "..............................",
    "...................kkkkkkkkk..",
    "kkkk.kkkkkkkkkkkkkkBTTTTTTTBk.",
    "kddkkBTTTTTTTTTTTTTTTTTTTTTTBk",
    "kddkkbBBBBBBBBBBBBBBBBBBBBBBbk",
    "kkkk.kkkkkkkkkkkkkkbBBBBBBBbk.",
    "...................kkkkkkkkk..",
  ],
  pipe: [
    "........................",
    "kkkk................kkkk",
    "kGGkkkkkkkkkkkkkkkkkkGGk",
    "kwGGwwwwwwwwwwwwwwwwGGwk",
    "kgGGGGGGGGGGGGGGGGGGGGgk",
    "kgggkkkkkkkkkkkkkkkkgggk",
    "kkkk................kkkk",
  ],
  crowbar: [
    "........................",
    "..kkk...................",
    ".krRkk..................",
    ".kRk.krkkkkkkkkkkkkkkkk.",
    "..k..kRRRRRRRRRRRRRRRRRk",
    ".....krrrrrrrrrrrrrrrrrk",
    "......kkkkkkkkkkkkkkkkk.",
  ],
  lockpick: [
    "............",
    "kkkk........",
    "kYyk.kkkkkk.",
    "kyyykGwwwwGk",
    "kkkk.kkkk.k.",
    "............",
  ],
  briefcase: [
    "................",
    ".....kkkkkk.....",
    ".....kk..kk.....",
    ".kkkkkkkkkkkkkk.",
    ".kBTTTTTTTTTTBk.",
    ".kBBBBBYYBBBBBk.",
    ".kbbbbbYYbbbbbk.",
    ".kBBBBBBBBBBBBk.",
    ".kbbbbbbbbbbbbk.",
    ".kkkkkkkkkkkkkk.",
  ],
  helmet: [
    "............",
    "....kkkk....",
    "..kkCCCCkk..",
    ".kCwCCCCCCk.",
    ".kCCCCCCCCk.",
    "kcccccccccck",
    "kkkkkkkkkkkk",
  ],
  radio: [
    "..............",
    "..........k...",
    ".........k....",
    ".kkkkkkkkkkkk.",
    ".kddddddddddk.",
    ".kdGGdddLLLdk.",
    ".kGwGGdddddk..",
    ".kdGGdkGkGkdk.",
    ".kddddddddddk.",
    ".kkkkkkkkkkkk.",
  ],
  flashlight: [
    "..............",
    "kkkkkkkkkk....",
    "kddddddddkkkk.",
    "kdGdddddddYYYk",
    "kddddddddkkkk.",
    "kkkkkkkkkk....",
  ],
  matches: [
    "............",
    "kkkkkkkkkkk.",
    "kRRRRRRRRRk.",
    "kRYYYYYYYRk.",
    "krrrrrrrrrk.",
    "kkkkkkkkkkk.",
  ],
  keys: [
    "..........",
    ".kkk......",
    "kYyYk.....",
    "kY.Ykkkkk.",
    "kYyYkyykyk",
    ".kkk..k.k.",
  ],
  book: [
    "............",
    ".kkkkkkkkkk.",
    ".kmmmmmmmsk.",
    ".kmYYYYmmsk.",
    ".kmmmmmmmsk.",
    ".kmmmmmmmsk.",
    ".kmmYYmmmsk.",
    ".kmmmmmmmsk.",
    ".kkkkkkkkkk.",
  ],
  bottle: [
    "..kk..",
    "..kk..",
    ".kCCk.",
    ".kCCk.",
    "kCwCCk",
    "kCwCCk",
    "ksssSk",
    "ksssSk",
    "kCCCCk",
    "kCCCCk",
    "kCCCCk",
    "kkkkkk",
  ],
  can: [
    "........",
    ".kkkkkk.",
    ".kGGGGk.",
    ".kRwRRk.",
    ".kRwRRk.",
    ".kssssk.",
    ".kRRRRk.",
    ".kGGGGk.",
    ".kkkkkk.",
  ],
  cup: [
    "..........",
    ".kkkkkkkk.",
    ".ksTTTTsk.",
    ".kRRRRRRk.",
    "..kssssk..",
    "..kRssRk..",
    "..kssssk..",
    "..kkkkkk..",
  ],
  mug: [
    "..........",
    "...S.S....",
    "..S.S.....",
    ".kkkkkkk..",
    ".ksssssskk",
    ".ksbbbbsk.k",
    ".kssssssk.k",
    ".ksssssskk",
    "..kkkkkk..",
  ],
  snack: [
    "..........",
    "..kkkkkk..",
    ".kYYYYYYk.",
    ".kYoYYoYk.",
    ".kooooook.",
    ".kYYoYYYk.",
    "..kkkkkk..",
  ],
  meds: [
    "..........",
    ".kkkkkkkk.",
    ".kwwwwwwk.",
    ".kwwlwwwk.",
    ".kwllLwwk.",
    ".kwwlwwwk.",
    ".kwwwwwwk.",
    ".kkkkkkkk.",
  ],
  gold: [
    "..........",
    "...kkkk...",
    "..kYYYYk..",
    ".kYwYYYYk.",
    ".kYYYYyYk.",
    "..kyyyyk..",
    "...kkkk...",
  ],
  tape: [
    "..........",
    ".kkkkkkkk.",
    ".kddddddk.",
    ".kdkdkdddk",
    ".kddddddk.",
    ".kmmmmmmk.",
    ".kkkkkkkk.",
  ],
  gadget: [
    "........",
    ".kkkkkk.",
    ".kddddk.",
    ".kdCCdk.",
    ".kdCCdk.",
    ".kddddk.",
    ".kdGGdk.",
    ".kkkkkk.",
  ],
  crate: [
    "..............",
    ".kkkkkkkkkkkk.",
    ".kTBTBTBTBTBk.",
    ".kBkkkkkkkkBk.",
    ".kTkTkkkkTkTk.",
    ".kBkkTkkTkkBk.",
    ".kTkkkTTkkkTk.",
    ".kBkkTkkTkkBk.",
    ".kTkTkkkkTkTk.",
    ".kBkkkkkkkkBk.",
    ".kTBTBTBTBTBk.",
    ".kkkkkkkkkkkk.",
  ],
  trash: [
    "........",
    "..kkkk..",
    ".kSsSSk.",
    "kSsSkSSk",
    "kSSsSsSk",
    ".kSSsSk.",
    "..kkkk..",
  ],
};

export function hasSprite(sprite: string) { return !!ART[sprite]; }

/** Draws a sprite to fit a w x h box, centered, optionally turned on its side. */
export function ItemSprite({ sprite, width, height, turned = false }: { sprite: string; width: number | string; height: number | string; turned?: boolean }) {
  const art = ART[sprite];
  if (!art) return null;
  const aw = Math.max(...art.map((r) => r.length));
  const ah = art.length;
  const rects: React.ReactElement[] = [];
  art.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const col = P[row[x]];
      if (col) rects.push(<rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill={col} />);
    }
  });
  const vw = turned ? ah : aw;
  const vh = turned ? aw : ah;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${vw} ${vh}`} shapeRendering="crispEdges" preserveAspectRatio="xMidYMid meet" style={{ imageRendering: "pixelated", filter: "drop-shadow(0 1px 0 rgba(0,0,0,.6))" }}>
      <g transform={turned ? `translate(${ah} 0) rotate(90)` : undefined}>{rects}</g>
    </svg>
  );
}
