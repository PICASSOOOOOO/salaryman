/**
 * What a shop's walls and tables are stocked with (user, Dec 22: "we need to upgrade our art"): every trade is dressed so
 * you know what it sells before you read the sign. Pure dressing: shelves hang on the walls and block nobody.
 */
export type GoodsKind =
  | "books" | "bottles" | "tins" | "boxes" | "screens" | "garments" | "shoes" | "tools" | "instruments" | "records" | "lamps"
  | "flowers" | "jewels" | "mirrors" | "salon" | "medicine" | "noodles" | "fish" | "paints" | "rugs" | "linen" | "files";

const BY_TRADE: Array<[RegExp, GoodsKind]> = [
  [/pharmacy|clinic/i, "medicine"], [/liquor|bar/i, "bottles"], [/tea|cafe/i, "tins"], [/restaurant|common table/i, "noodles"], [/fish/i, "fish"],
  [/record/i, "records"], [/studio|radio|music/i, "instruments"], [/tv|electronics|phone|terminal/i, "screens"], [/book|school|study/i, "books"],
  [/clothing/i, "garments"], [/shoe/i, "shoes"], [/tool|industrial|vehicle/i, "tools"], [/jewel|gold|antique/i, "jewels"], [/mirror/i, "mirrors"],
  [/light/i, "lamps"], [/salon|barber/i, "salon"], [/flower/i, "flowers"], [/art/i, "paints"], [/rug/i, "rugs"], [/mattress|hostel|furniture/i, "linen"],
  [/corner|store/i, "boxes"],
];
export const goodsFor = (trade: string): GoodsKind => BY_TRADE.find(([re]) => re.test(trade))?.[1] ?? "files";

/** Shops whose sales floor has display tables; the rest seat you, serve you or already show floor models. */
const TABLES = new Set<GoodsKind>(["books", "garments", "shoes", "records", "jewels", "flowers", "paints", "boxes", "tools", "mirrors", "lamps"]);
export const hasTables = (k: GoodsKind): boolean => TABLES.has(k);

/** "goods-books-12-s": kind, length in tiles, and the way the shelf faces. */
export type Face = "n" | "s" | "e" | "w";
export const goodsSprite = (k: GoodsKind, len: number, face: Face): string => `goods-${k}-${len}-${face}`;
