// THE FIELD — small shared visual pieces.
import type { ReactNode } from 'react';
import { motion } from 'framer-motion';
import { hhmm, type StageState } from './api';

export function cx(...c: Array<string | false | null | undefined>) { return c.filter(Boolean).join(' '); }

export function Panel({ title, icon, right, children, className, bodyClassName }: { title: string; icon?: ReactNode; right?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string }) {
  return (
    <section className={cx('flex h-full min-h-0 flex-col rounded-md border border-white/10 bg-black/40 backdrop-blur-sm', className)}>
      <header className="flex items-center justify-between gap-2 border-b border-white/10 px-3 py-1.5">
        <h3 className="flex items-center gap-1.5 text-[10px] font-bold tracking-[0.18em] text-emerald-300/90">{icon}{title}</h3>
        {right}
      </header>
      <div className={cx('min-h-0 flex-1 overflow-auto', bodyClassName ?? 'p-3')}>{children}</div>
    </section>
  );
}

export function Stat({ label, value, sub, valueClass }: { label: string; value: ReactNode; sub?: ReactNode; valueClass?: string }) {
  return (
    <div className="min-w-0 rounded border border-white/10 bg-white/[0.03] px-2.5 py-1.5">
      <div className="truncate text-[9px] font-bold tracking-[0.16em] text-muted-foreground">{label}</div>
      <div className={cx('truncate font-mono text-sm font-semibold tabular-nums', valueClass)}>{value}</div>
      {sub && <div className="truncate text-[10px] text-muted-foreground">{sub}</div>}
    </div>
  );
}

export function Gauge({ label, used, max, unit = '', danger = 0.8 }: { label: string; used: number; max: number; unit?: string; danger?: number }) {
  const frac = max > 0 ? Math.min(1, used / max) : 0;
  const color = frac >= 1 ? 'bg-rose-500' : frac >= danger ? 'bg-amber-400' : 'bg-emerald-400';
  return (
    <div className="space-y-1">
      <div className="flex justify-between text-[10px]"><span className="font-bold tracking-wider text-muted-foreground">{label}</span><span className="font-mono tabular-nums">{unit}{round(used)} / {unit}{round(max)}</span></div>
      <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
        <motion.div className={cx('h-full rounded-full', color)} initial={{ width: 0 }} animate={{ width: `${frac * 100}%` }} transition={{ duration: 0.6 }} />
      </div>
    </div>
  );
}
const round = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2));

const STAGE_STYLE: Record<StageState, string> = {
  pass: 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300',
  wait: 'border-amber-400/40 bg-amber-500/10 text-amber-300',
  block: 'border-rose-400/50 bg-rose-500/15 text-rose-300',
  idle: 'border-white/10 bg-white/[0.02] text-muted-foreground/60',
};
const STAGE_DOT: Record<StageState, string> = { pass: '●', wait: '◐', block: '✕', idle: '○' };

export function StageChip({ label, state, note }: { label: string; state: StageState; note: string }) {
  return (
    <div title={note} className={cx('min-w-0 flex-1 rounded border px-1.5 py-1', STAGE_STYLE[state])}>
      <div className="flex items-center gap-1 text-[9px] font-bold tracking-wider"><span>{STAGE_DOT[state]}</span>{label}</div>
      <div className="truncate text-[10px] opacity-90">{note}</div>
    </div>
  );
}

/** The trading day from 9:30 to the close, with the opening range, entry window, flat-by and now. */
export function SessionTimeline({ nowMin, orMinutes = 15, entriesFrom, entriesUntil, flatBy, closeMin = 960 }: {
  nowMin: number; orMinutes?: number; entriesFrom?: number | null; entriesUntil?: number | null; flatBy?: number; closeMin?: number;
}) {
  const open = 570;
  const span = closeMin - open;
  const pos = (m: number) => `${Math.max(0, Math.min(100, ((m - open) / span) * 100))}%`;
  const w = (a: number, b: number) => `${Math.max(0, Math.min(100, ((b - a) / span) * 100))}%`;
  const inSession = nowMin >= open && nowMin <= closeMin;
  return (
    <div className="space-y-1">
      <div className="relative h-5 overflow-hidden rounded bg-white/[0.04] ring-1 ring-white/10">
        <div className="absolute inset-y-0 bg-sky-400/25" style={{ left: pos(open), width: w(open, open + orMinutes) }} title="Opening range" />
        {entriesFrom != null && entriesUntil != null && (
          <div className="absolute inset-y-1 rounded-sm bg-emerald-400/20" style={{ left: pos(entriesFrom), width: w(entriesFrom, entriesUntil) }} title="Entry window" />
        )}
        {flatBy != null && <div className="absolute inset-y-0 w-0.5 bg-rose-400" style={{ left: pos(flatBy) }} title={`Flat by ${hhmm(flatBy)}`} />}
        {inSession && (
          <motion.div className="absolute inset-y-0 w-0.5 bg-white shadow-[0_0_8px_2px_rgba(255,255,255,0.6)]" style={{ left: pos(nowMin) }}
            animate={{ opacity: [1, 0.4, 1] }} transition={{ repeat: Infinity, duration: 1.6 }} />
        )}
      </div>
      <div className="flex justify-between font-mono text-[9px] text-muted-foreground">
        <span>9:30</span><span className="text-sky-300/80">OR</span><span className="text-emerald-300/80">entries</span><span className="text-rose-300/80">{flatBy != null ? `flat ${hhmm(flatBy)}` : ''}</span><span>{hhmm(closeMin)}</span>
      </div>
    </div>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <div className="flex h-full min-h-[80px] items-center justify-center p-4 text-center text-xs text-muted-foreground">{children}</div>;
}

export function Pill({ children, tone = 'muted' }: { children: ReactNode; tone?: 'good' | 'bad' | 'warn' | 'info' | 'muted' }) {
  const t = { good: 'border-emerald-400/40 text-emerald-300 bg-emerald-500/10', bad: 'border-rose-400/40 text-rose-300 bg-rose-500/10', warn: 'border-amber-400/40 text-amber-300 bg-amber-500/10', info: 'border-sky-400/40 text-sky-300 bg-sky-500/10', muted: 'border-white/15 text-muted-foreground bg-white/[0.03]' }[tone];
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded border px-1.5 py-0.5 text-[9px] font-bold tracking-wider', t)}>{children}</span>;
}

export const inputCls = 'h-7 w-full rounded border border-white/15 bg-black/50 px-2 font-mono text-xs text-foreground outline-none focus:border-emerald-400/60';
export const btnCls = 'inline-flex h-7 items-center justify-center gap-1 rounded border px-2.5 text-[10px] font-bold tracking-wider transition-colors disabled:opacity-40';
export const btnGhost = `${btnCls} border-white/15 bg-white/[0.03] text-muted-foreground hover:border-emerald-400/40 hover:text-emerald-300`;
export const btnGo = `${btnCls} border-emerald-400/50 bg-emerald-500/15 text-emerald-300 hover:bg-emerald-500/25`;
export const btnBad = `${btnCls} border-rose-400/50 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25`;
