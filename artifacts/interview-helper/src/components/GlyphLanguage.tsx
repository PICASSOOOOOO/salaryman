import { useMemo, useState } from 'react';
import { ArrowLeftRight, BookOpen, Copy, Delete, Download } from 'lucide-react';
import {
  fromSymbols,
  toSymbols,
  toTokens,
  type Glyph,
  type GlyphLanguage,
  type GlyphToken,
} from '@/lib/glyph-language';

// UI for glyph languages (Grey, …): drawing glyph text, a glyph keyboard,
// the alphabet chart, and a small standalone panel for the Classroom.

const btn =
  'flex items-center justify-center gap-1 px-2 py-1 text-[10px] font-bold rounded-md border border-pink-500/30 bg-pink-500/10 text-pink-400 hover:bg-pink-500/20 transition-colors disabled:opacity-40';
const panel = 'rounded-md border border-sky-400/20 bg-[#0b1020]';

export function GlyphIcon({ glyph, size = 20 }: { glyph: Glyph; size?: number }) {
  return (
    <svg
      viewBox="0 0 24 32"
      width={size}
      height={(size * 32) / 24}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={glyph.letter}
    >
      <path d={glyph.path} />
    </svg>
  );
}

function lines(tokens: GlyphToken[]): GlyphToken[][][] {
  const out: GlyphToken[][][] = [[[]]];
  for (const t of tokens) {
    const line = out[out.length - 1];
    if (t.kind === 'newline') out.push([[]]);
    else if (t.kind === 'space') line.push([]);
    else line[line.length - 1].push(t);
  }
  return out.map((l) => l.filter((w) => w.length > 0));
}

async function downloadPng(lang: GlyphLanguage, tokens: GlyphToken[], hints: boolean) {
  const cell = 34, rowH = hints ? 64 : 50, maxCols = 16, pad = 20;
  const rows: { tok: GlyphToken; col: number }[][] = [[]];
  let col = 0;
  for (const line of lines(tokens)) {
    for (const word of line) {
      if (col > 0 && col + word.length > maxCols) { rows.push([]); col = 0; }
      for (const t of word) { rows[rows.length - 1].push({ tok: t, col }); col++; }
      col++;
    }
    rows.push([]); col = 0;
  }
  while (rows.length > 1 && rows[rows.length - 1].length === 0) rows.pop();
  const width = pad * 2 + maxCols * cell;
  const height = pad * 2 + rows.length * rowH;
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const body = rows.map((r, ri) => r.map(({ tok, col: c }) => {
    const x = pad + c * cell, y = pad + ri * rowH;
    if (tok.kind === 'glyph') {
      const label = hints ? `<text x="${x + 13}" y="${y + 58}" fill="#7d8fb3" font-size="11" font-family="sans-serif" text-anchor="middle">${tok.glyph.letter}</text>` : '';
      return `<g transform="translate(${x},${y}) scale(1.1)"><path d="${tok.glyph.path}" fill="none" stroke="#cfe8ff" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></g>${label}`;
    }
    if (tok.kind === 'raw') return `<text x="${x + 13}" y="${y + 28}" fill="#cfe8ff" font-size="20" font-family="sans-serif" text-anchor="middle">${esc(tok.char)}</text>`;
    return '';
  }).join('')).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#0b1020"/>${body}</svg>`;
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width * 2; canvas.height = height * 2;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.scale(2, 2);
  ctx.drawImage(img, 0, 0);
  const a = document.createElement('a');
  a.href = canvas.toDataURL('image/png');
  a.download = `${lang.code}-message.png`;
  a.click();
}

/** Draws English text in a glyph language. `actions` adds copy / save / hints. */
export function GlyphText({
  language,
  text,
  actions = false,
  size = 18,
}: {
  language: GlyphLanguage;
  text: string;
  actions?: boolean;
  size?: number;
}) {
  const [hints, setHints] = useState(false);
  const [copied, setCopied] = useState(false);
  const tokens = useMemo(() => toTokens(language, text), [language, text]);
  const has = tokens.some((t) => t.kind === 'glyph');

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(toSymbols(language, text));
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch { /* clipboard blocked */ }
  };

  return (
    <div className="space-y-1.5">
      <div className={`${panel} px-3 py-2.5 space-y-2 max-h-64 overflow-y-auto min-h-[40px]`}>
        {lines(tokens).map((words, li) => (
          <div key={li} className="flex flex-wrap gap-x-3 gap-y-2 min-h-[1.25rem]">
            {words.map((w, wi) => (
              <span key={wi} className="inline-flex gap-0.5">
                {w.map((t, ti) =>
                  t.kind === 'glyph' ? (
                    <span key={ti} className="inline-flex flex-col items-center text-sky-200">
                      <GlyphIcon glyph={t.glyph} size={size} />
                      {hints && <span className="text-[9px] text-pink-300/70 leading-none mt-0.5">{t.glyph.letter}</span>}
                    </span>
                  ) : t.kind === 'raw' ? (
                    <span key={ti} className="text-xs text-sky-200 self-center">{t.char}</span>
                  ) : null,
                )}
              </span>
            ))}
          </div>
        ))}
      </div>
      {actions && has && (
        <div className="flex flex-wrap gap-1.5">
          <button className={btn} onClick={() => void copy()}><Copy className="w-3 h-3" /> {copied ? 'COPIED' : 'COPY'}</button>
          <button className={btn} onClick={() => void downloadPng(language, tokens, hints)}><Download className="w-3 h-3" /> SAVE IMAGE</button>
          <button className={btn} onClick={() => setHints((v) => !v)}>{hints ? 'HIDE LETTERS' : 'SHOW LETTERS'}</button>
        </div>
      )}
    </div>
  );
}

/**
 * Input for writing in a glyph language. `value` is the English reading of
 * what's been typed; tap glyphs or paste copied symbols to change it.
 */
export function GlyphKeyboard({
  language,
  value,
  onChange,
}: {
  language: GlyphLanguage;
  value: string;
  onChange: (english: string) => void;
}) {
  const [hints, setHints] = useState(false);
  const [paste, setPaste] = useState('');

  return (
    <div className="space-y-1.5">
      {value ? (
        <GlyphText language={language} text={value} size={16} />
      ) : (
        <div className={`${panel} px-3 py-2.5 text-[10px] text-muted-foreground/60`}>
          Tap {language.name} glyphs below, or paste copied {language.name} text.
        </div>
      )}
      <div className="grid grid-cols-7 gap-1">
        {language.glyphs.map((g) => (
          <button
            key={g.letter}
            onClick={() => onChange(value + g.letter.toLowerCase())}
            className="flex flex-col items-center justify-center py-1 rounded-md border border-sky-400/20 bg-sky-400/5 text-sky-200 hover:bg-sky-400/15 active:scale-95 transition"
            aria-label={`${language.name} ${g.letter}`}
          >
            <GlyphIcon glyph={g} size={16} />
            {hints && <span className="text-[8px] text-pink-300/70 leading-none mt-0.5">{g.letter}</span>}
          </button>
        ))}
        <button className={`${btn} col-span-2`} onClick={() => onChange(value + ' ')}>SPACE</button>
      </div>
      <div className="flex flex-wrap gap-1.5">
        <button className={btn} disabled={!value} onClick={() => onChange(value.slice(0, -1))}><Delete className="w-3 h-3" /> BACK</button>
        <button className={btn} disabled={!value} onClick={() => { onChange(''); setPaste(''); }}>CLEAR</button>
        <button className={btn} onClick={() => setHints((v) => !v)}>{hints ? 'HIDE HINTS' : 'SHOW HINTS'}</button>
      </div>
      <textarea
        value={paste}
        onChange={(e) => { setPaste(e.target.value); onChange(fromSymbols(language, e.target.value)); }}
        placeholder={`…or paste ${language.name} here (${toSymbols(language, 'hi')} = hi)`}
        className="w-full bg-background border border-border rounded-md px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground/50 outline-none resize-none"
        style={{ minHeight: 36 }}
      />
    </div>
  );
}

/** Collapsible A–Z chart for a glyph language. */
export function GlyphChart({ language }: { language: GlyphLanguage }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="space-y-1.5">
      <button className={`${btn} w-full`} onClick={() => setOpen((v) => !v)}>
        <BookOpen className="w-3 h-3" /> {open ? `HIDE ${language.name.toUpperCase()} ALPHABET` : `${language.name.toUpperCase()} ALPHABET`}
      </button>
      {open && (
        <div className={`${panel} grid grid-cols-9 gap-1 p-2`}>
          {language.glyphs.map((g) => (
            <div key={g.letter} className="flex flex-col items-center text-sky-200">
              <GlyphIcon glyph={g} size={16} />
              <span className="text-[9px] text-pink-300/80 mt-0.5">{g.letter}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Self-contained English ⇄ glyph-language panel (used in Classroom). */
export function GlyphTranslatorPanel({ language }: { language: GlyphLanguage }) {
  const [toGlyphs, setToGlyphs] = useState(true);
  const [english, setEnglish] = useState('');
  return (
    <div className="space-y-2" style={{ fontFamily: 'var(--font-sans)' }}>
      <div className="flex items-center gap-1.5">
        <span className="flex-1 text-center text-[10px] font-bold text-pink-300">{toGlyphs ? 'ENGLISH' : language.name.toUpperCase()}</span>
        <button className={btn} aria-label="Swap" onClick={() => setToGlyphs((v) => !v)}><ArrowLeftRight className="w-3 h-3" /></button>
        <span className="flex-1 text-center text-[10px] font-bold text-pink-300">{toGlyphs ? language.name.toUpperCase() : 'ENGLISH'}</span>
      </div>
      {toGlyphs ? (
        <>
          <textarea
            value={english}
            onChange={(e) => setEnglish(e.target.value)}
            placeholder={`Type English to write it in ${language.name}…`}
            className="w-full bg-background border border-border rounded-md px-3 py-2 text-xs text-foreground placeholder:text-muted-foreground/50 outline-none resize-none"
            style={{ minHeight: 48 }}
          />
          {english.trim() && <GlyphText language={language} text={english} actions />}
        </>
      ) : (
        <>
          <GlyphKeyboard language={language} value={english} onChange={setEnglish} />
          {english.trim() && (
            <div className="rounded-md border border-pink-500/20 bg-pink-500/5 px-3 py-2 text-xs text-pink-300 whitespace-pre-wrap">{english}</div>
          )}
        </>
      )}
      <GlyphChart language={language} />
    </div>
  );
}
