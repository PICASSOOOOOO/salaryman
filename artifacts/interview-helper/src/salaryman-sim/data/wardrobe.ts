/**
 * Everyone dresses like a real person (user, Dec 22: "we need to get our art style better, it looks rough"): a jacket, a
 * shirt, trousers or a skirt and shoes that go together but are not one color from head to toe. Uniformed roles keep
 * their uniform (you can still tell who is who) and only the person inside it changes; everyone else gets an outfit.
 * The body uses the same skin, hair and haircut as that person's portrait, and looks the same on every device.
 */
import type { PortraitSpec } from "./portraits";
import { ROSTER } from "./roster";
import { PATRONS } from "./patrons";

export type Hair = "slick" | "bob" | "long" | "crop" | "bald" | "bun";
export type Look = {
  pants?: number; shoe?: number; noTie?: boolean; noJacket?: boolean; suit: number; shirt: number; hair: number; skin: number; tie?: number; stripe?: number;
  hairStyle: Hair; cap?: number; skirt?: boolean; briefcase?: boolean; purse?: boolean; umbrella?: boolean; pocket?: number; wide?: number;
  /** born outside near the reclamation works: a tail, in this color */
  tail?: number;
  /** a long coat to the knee, an apron over the front, a hi-vis vest, glasses, a scarf */
  /** a plate carrier, a helmet and a holstered sidearm */
  armor?: boolean;
  coat?: boolean; apron?: number; vest?: number; glasses?: boolean; scarf?: number;
};

const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
const pick = <T,>(a: readonly T[], k: string): T => a[Math.floor(hash(k) * a.length)];
const num = (c: string) => Number.parseInt(c.slice(1), 16);

const SKIN = [0xf0c8a8, 0xdcae8c, 0xd5a585, 0xc79a76, 0xb88660, 0xa06e4a, 0x8a5a3c, 0x6e4630];
const HAIR = [0x2a2220, 0x3a2a20, 0x5a3a28, 0x7a5230, 0xa8744a, 0x8a8a92, 0x4a2a22];

/** Outfits: [jacket, shirt, trousers, shoes, tie or scarf]. Tuned to read apart from the pale stone floors. */
const SUITS = [
  [0x5a6478, 0xf0ece2, 0x4a5264, 0x3a2418, 0xb8443c], [0x7a5a3e, 0xe8e2d0, 0x3e3a3a, 0x3a2418, 0x2f6a5a], [0x3e5a50, 0xf0e8d4, 0x2e3c3a, 0x2a1c14, 0xd8a03c],
  [0x8a3f3a, 0xf2e6d8, 0x3a3440, 0x241a18, 0x2a3a5a], [0x46507e, 0xe6ecf4, 0x343a58, 0x2a1c14, 0xe0a84a], [0x6a4a66, 0xf0e4ec, 0x3c3444, 0x241a20, 0xd86a8a],
] as const;
const CASUAL = [
  // open jacket over a colored shirt, jeans or chinos
  [0x3f5f86, 0xf2efe6, 0x2f3a52, 0xe8e4da], [0xa8743a, 0xe8dcc4, 0x3a4254, 0x4a2e1c], [0x4f6b45, 0xf0e4c8, 0x6a5a44, 0x3a2618], [0xb4503c, 0xf4ece0, 0x34384a, 0xe8e4da],
  [0x3a7a78, 0xf0ecd8, 0x4a4038, 0x2a1e18], [0xc99a3e, 0xf6f0e0, 0x3a3f58, 0x5a3420],
] as const;
const TOPS = [
  // just a shirt or a sweater
  [0xd8644a, 0x3a4058], [0xe8b84a, 0x3e4660], [0x4a8a9a, 0x5a4a3c], [0x6a9a5a, 0x3a3a48], [0xf0ead8, 0x6a4a34], [0xb85a80, 0x34384e], [0x7a6ab0, 0x3a3440], [0xe08a4a, 0x2f4a50],
] as const;
const DRESSES = [[0xb43c4a, 0xb43c4a], [0x2f6a72, 0x24505a], [0xd89a3a, 0x7a4a2a], [0x5a4a8a, 0x40346a], [0xe8dcc8, 0x3a4a5a], [0x3f7a5a, 0x2e5a44]] as const;

const roster = new Map(ROSTER.map((n) => [n.id, n.face]));
let patrons: Map<string, PortraitSpec> | null = null;
const faceOf = (id: string): PortraitSpec | undefined => roster.get(id) ?? (patrons ??= new Map(PATRONS.map((p) => [p.id, p.face]))).get(id);

/** The person inside the clothes: skin, hair and haircut, from their portrait when they have one. */
function body(id: string, base: Look): Pick<Look, "skin" | "hair" | "hairStyle" | "glasses"> {
  const f = faceOf(id);
  const long = hash(`${id}:len`);
  if (f) return { skin: num(f.skin), hair: num(f.hair), hairStyle: f.hairStyle === "none" ? "bald" : f.hairStyle === "bob" && long < 0.3 ? "long" : f.hairStyle === "bob" && long < 0.5 ? "bun" : f.hairStyle, glasses: f.accessory === "glasses" };
  return { skin: pick(SKIN, `${id}:s`), hair: pick(HAIR, `${id}:h`), hairStyle: base.hairStyle === "long" ? "long" : pick(["slick", "crop", "bob", "bun", "long", "slick"] as const, `${id}:hs`), glasses: hash(`${id}:g`) < 0.15 };
}

const UNIFORM = new Set(["banker", "realtor", "medic", "crew", "builder", "security", "collector", "officeBoss", "yakuza", "thief", "refugee", "engineer", "receptionist", "outsider", "outsiderTail"]);
/** Never re-dressed: the player, other players, Toru, replicants. */
const FIXED = new Set(["boy", "girl", "replicant", "dancer"]);

export function dress(role: string, id: string, base: Look): Look {
  if (FIXED.has(role)) return base;
  const who = body(id, base);
  const fem = who.hairStyle === "bob" || who.hairStyle === "bun" || who.hairStyle === "long";
  if (UNIFORM.has(role)) return { ...base, ...who, ...(base.cap ? { hairStyle: who.hairStyle === "long" || who.hairStyle === "bun" ? who.hairStyle : "crop" as const } : {}) };
  if (role === "shopkeeper") {
    // shirtsleeves, an apron, dark trousers
    const [shirt, pants] = pick(TOPS, `${id}:t`);
    return { ...base, ...who, suit: shirt, shirt, pants, noJacket: true, noTie: true, apron: pick([0x5a3a26, 0x2f4a44, 0x3a3f58, 0x7a2f2a], `${id}:a`) };
  }
  const k = hash(`${id}:kind`);
  if (k < 0.3) { const [suit, shirt, pants, shoe, tie] = pick(SUITS, `${id}:o`); return { ...who, suit, shirt, pants, shoe, tie, noTie: fem, skirt: fem && k < 0.12, briefcase: k > 0.22 && !fem, purse: fem && k > 0.1 }; }
  if (k < 0.62) { const [suit, shirt, pants, shoe] = pick(CASUAL, `${id}:o`); return { ...who, suit, shirt, pants, shoe, noTie: true, coat: k < 0.4, scarf: k < 0.36 ? pick([0xd8644a, 0xe8c25a, 0x4a8a9a], `${id}:sc`) : undefined }; }
  if (fem && k < 0.8) { const [suit, pants] = pick(DRESSES, `${id}:o`); return { ...who, suit, shirt: suit, pants, noJacket: true, noTie: true, skirt: true, purse: k > 0.7 }; }
  const [shirt, pants] = pick(TOPS, `${id}:o`);
  return { ...who, suit: shirt, shirt, pants, shoe: hash(`${id}:sh`) < 0.5 ? 0xe8e4da : 0x3a2418, noJacket: true, noTie: true };
}
