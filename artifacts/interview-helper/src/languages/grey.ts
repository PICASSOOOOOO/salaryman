// ─────────────────────────────────────────────────────────────────────────────
// GREY — a glyph language for the salaryman translator.
//
// HOW TO EDIT THIS IN REPLIT
//   • Change a glyph:  edit its `path`. Paths are SVG stroke paths drawn on a
//     24 wide × 32 tall grid (0,0 is top-left). Commands: M x y = move,
//     L x y = line, H x = horizontal line, V y = vertical line,
//     C … = curve, Z = close. `circle(cx, cy, r)` draws a circle.
//     Tip: sketch at https://yqnn.github.io/svg-path-editor/ with a 24×32
//     viewBox and paste the result here.
//   • Change the copy/paste symbol: edit `symbol`. Each must be ONE
//     character, different from every other symbol, and not a plain letter,
//     digit or space.
//   • Rename the language: edit `name` (shown in the From/To dropdowns).
//     Leave `code` as 'grey' or saved user settings will reset.
//   • Add another glyph language: copy this file (e.g. languages/ember.ts),
//     give it a new `code` and `name`, then add it to languages/index.ts.
//
// After editing, run:  pnpm --filter @workspace/interview-helper test -- glyph
// The test checks every language for 26 letters and unique symbols.
//
// C, D, L, M and R were partly hidden in the original picture; their shapes
// are best guesses.
// ─────────────────────────────────────────────────────────────────────────────

import { circle, type GlyphLanguage } from '@/lib/glyph-language';

export const GREY: GlyphLanguage = {
  code: 'grey',
  name: 'Grey',
  glyphs: [
    { letter: 'A', symbol: '⍋', path: 'M12 2V30 M12 8L4.5 23H19.5Z' },
    { letter: 'B', symbol: '⏚', path: 'M12 3V13 M3 13H21 M3 19H21 M6 25H18' },
    { letter: 'C', symbol: '☊', path: `M6.5 22C5 7 19 7 17.5 22 ${circle(6.5, 25, 3)} ${circle(17.5, 25, 3)}` },
    { letter: 'D', symbol: '⎅', path: 'M7 8H4V24H7 M17 8H20V24H17 M12 4V28' },
    { letter: 'E', symbol: '⋓', path: 'M4 5V17C4 27 20 27 20 17V5 M12 5V25' },
    { letter: 'F', symbol: '⏥', path: 'M9 6C12 3.5 17 3.5 19 6L15 27H5Z' },
    { letter: 'G', symbol: '☌', path: `${circle(10, 22, 6)} M14.5 17.5L21 5` },
    { letter: 'H', symbol: '⊑', path: 'M5 4H19 M5 4V22H19 M3 27H21' },
    { letter: 'I', symbol: '⫯', path: `${circle(12, 7, 4)} M12 11V28 M8 28H16` },
    { letter: 'J', symbol: '⍭', path: 'M12 3V29 M6 11H18' },
    { letter: 'K', symbol: '☍', path: `${circle(7, 24, 4)} ${circle(17, 9, 4)} M9.5 20.8L14.5 12.2` },
    { letter: 'L', symbol: 'ᒧ', path: 'M8 6L5 26H15 M20 6L15 26 M13 6L10.5 19' },
    { letter: 'M', symbol: '⋔', path: 'M4 27V16C4 6 20 6 20 16V27 M12 3V29' },
    { letter: 'N', symbol: '⩚', path: 'M4 24L12 6L20 24 M2 28H22' },
    { letter: 'O', symbol: '⍜', path: `${circle(12, 14, 7)} M3 27H21` },
    { letter: 'P', symbol: '⌿', path: 'M6 28L18 4 M4 16H20' },
    { letter: 'Q', symbol: '⫛', path: 'M4 15C4 5 20 5 20 15H4 M12 15V28 M8 28H16' },
    { letter: 'R', symbol: '⍀', path: 'M6 4L18 28 M4 16H20' },
    { letter: 'S', symbol: '⌇', path: 'M12 3C5 7 19 11 12 15C5 19 19 23 12 28' },
    { letter: 'T', symbol: '⏁', path: `M4 4H20 M12 4V29 ${circle(12, 17, 6)}` },
    { letter: 'U', symbol: '⎍', path: 'M2 27H7V6H17V27H22' },
    { letter: 'V', symbol: '⟒', path: 'M12 4L20 13.5L12 23L4 13.5Z M2 27H22' },
    { letter: 'W', symbol: '⍙', path: 'M12 5L19.5 22H4.5Z M12 12V22 M3 27H21' },
    { letter: 'X', symbol: '⌖', path: `${circle(12, 16, 6)} M12 5V27 M1 16H23` },
    { letter: 'Y', symbol: '⊬', path: 'M6 4V28 M4 26L20 6 M2 16H22' },
    { letter: 'Z', symbol: '⋉', path: 'M5 5V27 M5 5L20 27 M5 27L20 5' },
  ],
};
