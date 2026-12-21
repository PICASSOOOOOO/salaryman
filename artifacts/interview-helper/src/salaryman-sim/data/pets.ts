/**
 * Pets, first slice (user, Dec 22: "pets as companions can be found, adopted or purchased, all breeds").
 * Strays turn up in the lobby's quiet corners, the same ones for every player on a given day. Share some food with one
 * and it follows you home: your companion walks at your heel on every floor and is saved on the device. A pet shop,
 * a shelter and the black-market trade come next (names to ask the user).
 */
export type Species = "dog" | "cat";
export type Breed = { species: Species; breed: string; color: number; size: number };

/** Every breed has a coat color and a size (1 = a medium dog). Working list, the user can add any. */
export const BREEDS: Breed[] = [
  { species: "dog", breed: "SHIBA INU", color: 0xd08a3c, size: 0.85 },
  { species: "dog", breed: "AKITA", color: 0xe0c08a, size: 1.15 },
  { species: "dog", breed: "STREET MUTT", color: 0x8a6a4a, size: 0.95 },
  { species: "dog", breed: "BLACK LAB", color: 0x1a1816, size: 1.1 },
  { species: "dog", breed: "CORGI", color: 0xd9903e, size: 0.7 },
  { species: "dog", breed: "GERMAN SHEPHERD", color: 0x6a4a2a, size: 1.2 },
  { species: "dog", breed: "DALMATIAN", color: 0xf2f0ea, size: 1.1 },
  { species: "dog", breed: "PUG", color: 0xc8b090, size: 0.6 },
  { species: "dog", breed: "THAI RIDGEBACK", color: 0x9a5a34, size: 1.05 },
  { species: "dog", breed: "GREYHOUND", color: 0x9a9aa2, size: 1.1 },
  { species: "cat", breed: "TABBY", color: 0xb07a40, size: 0.6 },
  { species: "cat", breed: "BLACK CAT", color: 0x141216, size: 0.6 },
  { species: "cat", breed: "SIAMESE", color: 0xe8dcc4, size: 0.6 },
  { species: "cat", breed: "CALICO", color: 0xe0a060, size: 0.6 },
  { species: "cat", breed: "KORAT", color: 0x8a96a6, size: 0.6 },
  { species: "cat", breed: "WHITE CAT", color: 0xf4f2ee, size: 0.58 },
];

export const COMPANION_ID = "pet-companion";
const KEY = "salaryman.sim.pet";
export type Companion = { breed: string; name: string; since: number; pettedAt?: number };

export function loadCompanion(): Companion | null {
  try { const o = JSON.parse(localStorage.getItem(KEY) ?? "null") as Companion | null; return o && typeof o.breed === "string" ? o : null; } catch { return null; }
}
export function saveCompanion(c: Companion | null): void {
  try { if (c) localStorage.setItem(KEY, JSON.stringify(c)); else localStorage.removeItem(KEY); } catch { /* private mode */ }
}
export const breedOf = (name: string) => BREEDS.find((b) => b.breed === name) ?? BREEDS[2];

/** The renderer's kind for a pet: "pet-dog-<hex>-<size*100>". */
export const petKind = (b: Breed) => `pet-${b.species}-${b.color.toString(16).padStart(6, "0")}-${Math.round(b.size * 100)}`;
export function parsePetKind(kind: string): { species: Species; color: number; size: number } | null {
  const m = /^pet-(dog|cat)-([0-9a-f]{6})-(\d+)$/.exec(kind);
  return m ? { species: m[1] as Species, color: parseInt(m[2], 16), size: Number(m[3]) / 100 } : null;
}

const hash = (s: string) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };

/** Today's strays in the lobby: two or three, by the day, the same for every player. Spots are (x, y) candidates the
 *  caller filters for walkable tiles. */
export function straysToday(day: number, spots: ReadonlyArray<{ x: number; y: number }>): Array<{ id: string; breed: Breed; x: number; y: number }> {
  if (!spots.length) return [];
  const n = 2 + (hash(`n${day}`) % 2);
  const out: Array<{ id: string; breed: Breed; x: number; y: number }> = [];
  for (let i = 0; i < n; i++) {
    const h = hash(`stray${day}:${i}`);
    const spot = spots[h % spots.length];
    if (out.some((o) => o.x === spot.x && o.y === spot.y)) continue;
    out.push({ id: `stray-${day}-${i}`, breed: BREEDS[(h >>> 8) % BREEDS.length], x: spot.x, y: spot.y });
  }
  return out;
}

/** Names a new companion picks up, by species (renamable later). */
const DOG_NAMES = ["BISCUIT", "MOCHI", "RUSTY", "KOJI", "PEPPER", "BOSS", "NOODLE", "TOFU"];
const CAT_NAMES = ["MISO", "SMOKE", "PENNY", "SUSHI", "GHOST", "LUNA", "TAMA", "INK"];
export const nameFor = (b: Breed, seed: string) => (b.species === "dog" ? DOG_NAMES : CAT_NAMES)[hash(seed) % 8];

/** What a stray will take: anything you can eat. */
export const isPetFood = (item: string) => /SNACK|CRACKER|FISH|MACKEREL|BROTH|RICE|DUMPLING|NOODLE|RAMEN|HOT DOG|BURGER|FRIES|CROISSANT|PASTRY|BAR\b/i.test(item);

export const PET_LINES: Record<Species, string[]> = {
  dog: ["wags its whole body.", "leans into your leg.", "sniffs your pocket for snacks.", "sits, very proud of itself."],
  cat: ["blinks slowly at you.", "rubs against your shin.", "pretends it didn't notice you.", "purrs like a small engine."],
};
/** Petting your companion lifts you a little, once every ten minutes: a quarter heart. */
export const PET_LIFT_MS = 10 * 60_000;
