import { describe, expect, it } from 'vitest';
import { GLYPH_LANGUAGES, getGlyphLanguage } from '@/languages';
import { GREY } from '@/languages/grey';
import { containsSymbols, foldToLatin, fromSymbols, sentenceCase, toSymbols, toTokens, validateGlyphLanguage } from './glyph-language';

describe('glyph languages', () => {
  it('every language in src/languages is valid', () => {
    for (const lang of GLYPH_LANGUAGES) expect(validateGlyphLanguage(lang)).toEqual([]);
  });

  it('language codes are unique and findable', () => {
    expect(new Set(GLYPH_LANGUAGES.map((l) => l.code)).size).toBe(GLYPH_LANGUAGES.length);
    expect(getGlyphLanguage('grey')).toBe(GREY);
    expect(getGlyphLanguage('en')).toBe(undefined);
  });

  it('catches a broken edit', () => {
    const broken = { ...GREY, glyphs: GREY.glyphs.map((g) => (g.letter === 'B' ? { ...g, symbol: '⍋' } : g)) };
    expect(validateGlyphLanguage(broken).length).toBe(1);
  });
});

describe('Grey', () => {
  it('round-trips English through symbols', () => {
    const text = 'Meet me at the gate, 9 PM! Bring the key.';
    expect(fromSymbols(GREY, toSymbols(GREY, text))).toBe('Meet me at the gate, 9 pm! Bring the key.');
  });

  it('folds accents', () => {
    expect(foldToLatin('Đường Phố')).toBe('Duong Pho');
    expect(fromSymbols(GREY, toSymbols(GREY, 'Xin chào'))).toBe('Xin chao');
  });

  it('tokenises spaces, newlines and punctuation', () => {
    expect(toTokens(GREY, 'a b\n?').map((t) => t.kind)).toEqual(['glyph', 'space', 'glyph', 'newline', 'raw']);
  });

  it('ignores variation selectors and detects symbols', () => {
    expect(fromSymbols(GREY, '⊑️⫯')).toBe('Hi');
    expect(containsSymbols(GREY, 'hello')).toBe(false);
    expect(containsSymbols(GREY, '⊑⫯ there')).toBe(true);
  });

  it('sentence-cases decoded text', () => {
    expect(sentenceCase('HELLO. HOW ARE YOU\nGOOD')).toBe('Hello. How are you\nGood');
  });
});
