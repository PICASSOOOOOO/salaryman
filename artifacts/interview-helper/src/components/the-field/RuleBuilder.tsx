// THE FIELD — visual rule builder (used by conditional orders, alerts and Custom Rules).
import { Plus, Trash2, FlaskConical } from 'lucide-react';
import { useFieldActions, type Indicator, type IndicatorRef, type Operator, type Rule, type RuleGroup } from './api';
import { btnGhost, inputCls, cx } from './ui';

const INDICATORS: Array<{ id: Indicator; label: string; period?: number }> = [
  { id: 'price', label: 'Price' }, { id: 'ema', label: 'EMA', period: 9 }, { id: 'sma', label: 'SMA', period: 20 },
  { id: 'rsi', label: 'RSI', period: 14 }, { id: 'vwap', label: 'VWAP' }, { id: 'bb_upper', label: 'Boll. upper', period: 20 },
  { id: 'bb_lower', label: 'Boll. lower', period: 20 }, { id: 'volume', label: 'Volume' }, { id: 'volume_sma', label: 'Avg volume', period: 20 },
];
const OPS: Array<{ id: Operator; label: string }> = [
  { id: '>', label: '>' }, { id: '<', label: '<' }, { id: '>=', label: '≥' }, { id: '<=', label: '≤' },
  { id: 'crosses_above', label: 'crosses above' }, { id: 'crosses_below', label: 'crosses below' },
];
const hasPeriod = (i: Indicator) => INDICATORS.find(x => x.id === i)?.period !== undefined;

export const DEFAULT_GROUP: RuleGroup = {
  match: 'all',
  rules: [{ left: { indicator: 'ema', period: 9 }, op: 'crosses_above', right: { indicator: 'ema', period: 21 } }],
};

function RefPicker({ value, onChange }: { value: IndicatorRef; onChange: (v: IndicatorRef) => void }) {
  return (
    <div className="flex gap-1">
      <select className={cx(inputCls, 'w-auto')} value={value.indicator}
        onChange={e => { const i = e.target.value as Indicator; onChange({ indicator: i, ...(hasPeriod(i) ? { period: INDICATORS.find(x => x.id === i)!.period } : {}) }); }}>
        {INDICATORS.map(i => <option key={i.id} value={i.id}>{i.label}</option>)}
      </select>
      {hasPeriod(value.indicator) && (
        <input className={cx(inputCls, 'w-12')} value={value.period ?? ''} onChange={e => onChange({ ...value, period: Number(e.target.value.replace(/\D/g, '')) || undefined })} />
      )}
    </div>
  );
}

export function RuleBuilder({ value, onChange, botId, symbol, compact }: { value: RuleGroup; onChange: (g: RuleGroup) => void; botId?: number; symbol?: string; compact?: boolean }) {
  // Hooks must run on every render; the tester is only shown when a bot is given.
  const actions = useFieldActions(botId ?? 0);
  const evalM = botId ? actions.evaluate : null;
  const set = (i: number, r: Rule) => onChange({ ...value, rules: value.rules.map((x, j) => (j === i ? r : x)) });
  return (
    <div className="space-y-1.5">
      <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
        <span>Match</span>
        <select className={cx(inputCls, 'w-auto')} value={value.match} onChange={e => onChange({ ...value, match: e.target.value as 'all' | 'any' })}>
          <option value="all">ALL rules (and)</option><option value="any">ANY rule (or)</option>
        </select>
      </div>
      {value.rules.map((r, i) => {
        const numeric = typeof r.right === 'number';
        return (
          <div key={i} className={cx('flex flex-wrap items-center gap-1 rounded border border-white/10 bg-white/[0.02] p-1.5', compact && 'text-[10px]')}>
            <RefPicker value={r.left} onChange={left => set(i, { ...r, left })} />
            <select className={cx(inputCls, 'w-auto')} value={r.op} onChange={e => set(i, { ...r, op: e.target.value as Operator })}>
              {OPS.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
            <select className={cx(inputCls, 'w-auto')} value={numeric ? 'num' : 'ind'} onChange={e => set(i, { ...r, right: e.target.value === 'num' ? 50 : { indicator: 'ema', period: 21 } })}>
              <option value="ind">indicator</option><option value="num">number</option>
            </select>
            {numeric
              ? <input className={cx(inputCls, 'w-20')} value={String(r.right)} onChange={e => set(i, { ...r, right: Number(e.target.value) || 0 })} />
              : <RefPicker value={r.right as IndicatorRef} onChange={right => set(i, { ...r, right })} />}
            {value.rules.length > 1 && (
              <button className="ml-auto text-muted-foreground hover:text-rose-300" onClick={() => onChange({ ...value, rules: value.rules.filter((_, j) => j !== i) })}><Trash2 className="h-3.5 w-3.5" /></button>
            )}
          </div>
        );
      })}
      <div className="flex flex-wrap items-center gap-1.5">
        {value.rules.length < 10 && (
          <button className={btnGhost} onClick={() => onChange({ ...value, rules: [...value.rules, { left: { indicator: 'rsi', period: 14 }, op: '<', right: 70 }] })}>
            <Plus className="h-3 w-3" /> RULE
          </button>
        )}
        {evalM && symbol && (
          <button className={btnGhost} disabled={evalM.isPending} onClick={() => evalM.mutate({ symbol, condition: value })}>
            <FlaskConical className="h-3 w-3" /> TEST ON {symbol} NOW
          </button>
        )}
      </div>
      {evalM?.data && (
        <div className={cx('rounded border p-1.5 text-[10px]', evalM.data.passed ? 'border-emerald-400/40 text-emerald-300' : 'border-white/10 text-muted-foreground')}>
          <div className="font-bold">{evalM.data.passed ? '✓ WOULD FIRE NOW' : '✗ NOT RIGHT NOW'} <span className="font-normal opacity-70">({evalM.data.bars} bars, {evalM.data.source} data)</span></div>
          {evalM.data.results.map((x, i) => <div key={i} className="font-mono">{x.passed ? '✓' : '✗'} {x.description}{x.left !== null && ` · ${x.left.toFixed(2)}`}{x.right !== null && ` vs ${x.right.toFixed(2)}`}</div>)}
        </div>
      )}
      {evalM?.error && <p className="text-[10px] text-rose-300">{(evalM.error as Error).message}</p>}
    </div>
  );
}
