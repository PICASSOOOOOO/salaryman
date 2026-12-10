// Glyph languages that appear in the translator's From/To dropdowns.
// To add one: create a file like grey.ts and list it here.

import type { GlyphLanguage } from '@/lib/glyph-language';
import { GREY } from './grey';

export const GLYPH_LANGUAGES: readonly GlyphLanguage[] = [GREY];

export function getGlyphLanguage(code: string | null | undefined): GlyphLanguage | undefined {
  return GLYPH_LANGUAGES.find((l) => l.code === code);
}
