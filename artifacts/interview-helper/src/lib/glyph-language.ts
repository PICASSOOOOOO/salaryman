// Engine for glyph languages (Grey and any you add in src/languages/).
// A glyph language maps each English letter A–Z to a drawn glyph plus a
// copyable look-alike Unicode symbol. Translating into one goes
// "any language → English → glyphs"; out of one goes "glyphs → English → any".

export type Letter =
  | 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J' | 'K' | 'L' | 'M'
  | 'N' | 'O' | 'P' | 'Q' | 'R' | 'S' | 'T' | 'U' | 'V' | 'W' | 'X' | 'Y' | 'Z';

export const LETTERS: readonly Letter[] = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('') as Letter[];

export interface Glyph {
  letter: Letter;
  /** One character used when copying/pasting text in this language. */
  symbol: string;
  /** SVG stroke path on a 24×32 grid. */
  path: string;
}

export interface GlyphLanguage {
  code: string;
  name: string;
  glyphs: readonly Glyph[];
}

/** SVG path for a circle, for use inside glyph paths. */
export const circle = (cx: number, cy: number, r: number) =>
  `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`;

interface Index { byLetter: Map<string, Glyph>; bySymbol: Map<string, Glyph> }
const cache = new WeakMap<GlyphLanguage, Index>();
function index(lang: GlyphLanguage): Index {
  let i = cache.get(lang);
  if (!i) {
    i = {
      byLetter: new Map(lang.glyphs.map((g) => [g.letter, g])),
      bySymbol: new Map(lang.glyphs.map((g) => [g.symbol, g])),
    };
    cache.set(lang, i);
  }
  return i;
}

/** Problems with a language definition (empty list = valid). Used by tests. */
export function validateGlyphLanguage(lang: GlyphLanguage): string[] {
  const problems: string[] = [];
  if (!/^[a-z][a-z0-9-]*$/.test(lang.code)) problems.push(`code "${lang.code}" must be lowercase letters/digits`);
  if (!lang.name.trim()) problems.push('name is empty');
  for (const l of LETTERS) {
    const n = lang.glyphs.filter((g) => g.letter === l).length;
    if (n !== 1) problems.push(`letter ${l} appears ${n} times (needs exactly 1)`);
  }
  const seen = new Map<string, string>();
  for (const g of lang.glyphs) {
    if (Array.from(g.symbol).length !== 1) problems.push(`${g.letter}: symbol "${g.symbol}" must be one character`);
    if (/[A-Za-z0-9\s]/.test(g.symbol)) problems.push(`${g.letter}: symbol can't be a letter, digit or space`);
    const prev = seen.get(g.symbol);
    if (prev) problems.push(`${g.letter} and ${prev} share the symbol "${g.symbol}"`);
    seen.set(g.symbol, g.letter);
    if (!/^\s*M/i.test(g.path)) problems.push(`${g.letter}: path must start with M`);
  }
  return problems;
}

export function glyphFor(lang: GlyphLanguage, letter: string): Glyph | undefined {
  return index(lang).byLetter.get(letter.toUpperCase());
}

/** Fold accents so Vietnamese, French, etc. map to A–Z ("Đường" → "Duong"). */
export function foldToLatin(text: string): string {
  return text
    .replace(/[đĐ]/g, (c) => (c === 'đ' ? 'd' : 'D'))
    .replace(/[ßẞ]/g, 'ss')
    .replace(/[æÆ]/g, 'ae')
    .replace(/[øØ]/g, 'o')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

export type GlyphToken =
  | { kind: 'glyph'; glyph: Glyph }
  | { kind: 'space' }
  | { kind: 'newline' }
  | { kind: 'raw'; char: string };

/** English text → tokens for drawing. Non-letters pass through as raw. */
export function toTokens(lang: GlyphLanguage, english: string): GlyphToken[] {
  const { byLetter } = index(lang);
  return Array.from(foldToLatin(english)).map((ch): GlyphToken => {
    if (ch === '\n') return { kind: 'newline' };
    if (/\s/.test(ch)) return { kind: 'space' };
    const g = byLetter.get(ch.toUpperCase());
    return g ? { kind: 'glyph', glyph: g } : { kind: 'raw', char: ch };
  });
}

/** English → copyable symbols ("hi" → "⊑⫯" in Grey). */
export function toSymbols(lang: GlyphLanguage, english: string): string {
  return toTokens(lang, english)
    .map((t) => (t.kind === 'glyph' ? t.glyph.symbol : t.kind === 'space' ? ' ' : t.kind === 'newline' ? '\n' : t.char))
    .join('');
}

/** Copied symbols → English (lowercase, sentences capitalised). */
export function fromSymbols(lang: GlyphLanguage, text: string): string {
  const { bySymbol } = index(lang);
  const raw = Array.from(text.replace(/︎|️/g, ''))
    .map((ch) => bySymbol.get(ch)?.letter ?? ch)
    .join('');
  return sentenceCase(raw);
}

export function containsSymbols(lang: GlyphLanguage, text: string): boolean {
  const { bySymbol } = index(lang);
  return Array.from(text).some((ch) => bySymbol.has(ch));
}

/** "HELLO THERE. HOW ARE YOU" → "Hello there. How are you" */
export function sentenceCase(text: string): string {
  return text.toLowerCase().replace(/(^\s*|[.!?]\s+|\n\s*)([a-z])/g, (_, a: string, b: string) => a + b.toUpperCase());
}
