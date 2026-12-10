// THE FIELD — conditional orders, alerts and the Custom Rules strategy.
import { useEffect, useState } from 'react';
import { Bell, BellOff, Plus, Trash2, Workflow, X, Wand2 } from 'lucide-react';
import { useAlerts, useConditional, useFieldActions, useStrategies, type RuleGroup } from './api';
import { DEFAULT_GROUP, RuleBuilder } from './RuleBuilder';
import { Empty, Pill, btnGhost, btnGo, inputCls, cx } from './ui';

const statusTone = (s: string) => (s === 'PENDING' || s === 'ACTIVE' ? 'info' : s === 'TRIGGERED' ? 'good' : s === 'FAILED' ? 'bad' : 'muted') as 'info' | 'good' | 'bad' | 'muted';
const ruleText = (g: RuleGroup) => g.rules.map(r => {
  const side = (x: RuleGroup['rules'][number]['right']) => (typeof x === 'number' ? String(x) : `${x.indicator.toUpperCase()}${x.period ? `(${x.period})` : ''}`);
  return `${side(r.left)} ${r.op.replace('_', ' ')} ${side(r.right)}`;
}).join(g.match === 'all' ? ' AND ' : ' OR ');

// ── Conditional orders ──────────────────────────────────────────────────────

export function ConditionalPanel({ botId, symbol }: { botId: number; symbol: string }) {
  const q = useConditional(botId);
  const a = useFieldActions(botId);
  const [open, setOpen] = useState(false);
  const [sym, setSym] = useState(symbol);
  const [cond, setCond] = useState<RuleGroup>(DEFAULT_GROUP);
  const [side, setSide] = useState<'BUY' | 'SELL'>('BUY');
  const [qty, setQty] = useState('10');
  const [exit, setExit] = useState<'none' | 'trail'>('trail');
  const [sl, setSl] = useState('2');
  const [expires, setExpires] = useState('');
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setSym(symbol), [symbol]);

  const create = async () => {
    setErr(null);
    const s = sym.trim().toUpperCase();
    const quantity = Number(qty);
    const entry = { kind: 'single' as const, symbol: s, side, quantity, type: 'MARKET' as const };
    const exitSide = side === 'BUY' ? 'SELL' as const : 'BUY_TO_COVER' as const;
    // A market entry's fill price isn't known in advance, so its exit is a trailing stop (set in %).
    const ticket = exit === 'none' || side === 'SELL' ? entry
      : { kind: 'trigger' as const, first: entry, then: { kind: 'single' as const, symbol: s, side: exitSide, quantity, type: 'TRAILING_STOP' as const, trail: { by: 'percent' as const, amount: Number(sl) }, duration: 'GOOD_TILL_CANCEL' as const } };
    try {
      await a.addConditional.mutateAsync({ symbol: s, condition: cond, ticket, ...(expires ? { expiresAt: new Date(expires).toISOString() } : {}) });
      setOpen(false);
    } catch (e) { setErr((e as Error).message); }
  };

  const rows = q.data?.conditionalOrders ?? [];
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Workflow className="h-4 w-4 text-sky-300" />
        <span className="text-xs font-bold tracking-[0.2em]">CONDITIONAL ORDERS</span>
        <span className="text-[10px] text-muted-foreground">Wait for your conditions, then send the order once.</span>
        <button className={cx(btnGo, 'ml-auto')} onClick={() => setOpen(o => !o)}>{open ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}{open ? 'CLOSE' : 'NEW'}</button>
      </div>
      {open && (
        <div className="space-y-2 rounded-md border border-sky-400/30 bg-sky-500/[0.04] p-2.5">
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-[9px] font-bold tracking-wider text-muted-foreground">SYMBOL<input className={cx(inputCls, 'w-24')} value={sym} onChange={e => setSym(e.target.value.toUpperCase())} /></label>
            <span className="pb-1.5 text-[10px] text-muted-foreground">WHEN</span>
          </div>
          <RuleBuilder value={cond} onChange={setCond} botId={botId} symbol={sym} />
          <div className="flex flex-wrap items-end gap-2 border-t border-white/10 pt-2">
            <span className="pb-1.5 text-[10px] text-muted-foreground">THEN</span>
            <select className={cx(inputCls, 'w-auto')} value={side} onChange={e => setSide(e.target.value as 'BUY' | 'SELL')}><option value="BUY">BUY</option><option value="SELL">SELL (held shares)</option></select>
            <label className="text-[9px] font-bold tracking-wider text-muted-foreground">QTY<input className={cx(inputCls, 'w-16')} value={qty} onChange={e => setQty(e.target.value.replace(/\D/g, ''))} /></label>
            {side === 'BUY' && <select className={cx(inputCls, 'w-auto')} value={exit} onChange={e => setExit(e.target.value as 'none' | 'trail')}>
              <option value="trail">+ trailing stop</option><option value="none">no exit</option>
            </select>}
            {side === 'BUY' && exit === 'trail' && <label className="text-[9px] font-bold tracking-wider text-rose-300/80">TRAIL %<input className={cx(inputCls, 'w-14')} value={sl} onChange={e => setSl(e.target.value)} /></label>}
            <label className="text-[9px] font-bold tracking-wider text-muted-foreground">EXPIRES (optional)<input type="datetime-local" className={cx(inputCls, 'w-auto')} value={expires} onChange={e => setExpires(e.target.value)} /></label>
            <button className={cx(btnGo, 'ml-auto')} disabled={a.addConditional.isPending || !sym || !(Number(qty) > 0)} onClick={create}>ARM CONDITIONAL</button>
          </div>
          {err && <p className="text-[11px] text-rose-300">{err}</p>}
        </div>
      )}
      {rows.length === 0 ? <Empty>No conditional orders yet.</Empty> : (
        <div className="space-y-1">
          {rows.map(c => (
            <div key={c.id} className="flex flex-wrap items-center gap-2 rounded border border-white/10 bg-white/[0.02] px-2 py-1.5 text-[11px]">
              <span className="font-mono font-bold">{c.symbol}</span>
              <Pill tone={statusTone(c.status)}>{c.status}</Pill>
              <span className="min-w-0 flex-1 truncate font-mono text-muted-foreground" title={ruleText(c.condition)}>WHEN {ruleText(c.condition)}</span>
              {c.lastResult && <span className="max-w-[40%] truncate text-[10px] text-muted-foreground" title={c.lastResult}>last: {c.lastResult}</span>}
              {c.status === 'PENDING' && <button className="text-muted-foreground hover:text-rose-300" title="Cancel" onClick={() => a.cancelConditional.mutate(c.id)}><X className="h-3.5 w-3.5" /></button>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Alerts ──────────────────────────────────────────────────────────────────

export function AlertsPanel({ botId, symbol }: { botId: number; symbol: string }) {
  const q = useAlerts(botId);
  const a = useFieldActions(botId);
  const [open, setOpen] = useState(false);
  const [sym, setSym] = useState(symbol);
  const [cond, setCond] = useState<RuleGroup>({ match: 'all', rules: [{ left: { indicator: 'price' }, op: 'crosses_above', right: { indicator: 'vwap' } }] });
  const [message, setMessage] = useState('');
  const [repeat, setRepeat] = useState<'once' | 'always'>('once');
  const [cooldown, setCooldown] = useState('30');
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => setSym(symbol), [symbol]);

  const create = async () => {
    setErr(null);
    try { await a.addAlert.mutateAsync({ symbol: sym, condition: cond, message, repeat, cooldownMinutes: Number(cooldown) }); setOpen(false); setMessage(''); }
    catch (e) { setErr((e as Error).message); }
  };
  const rows = q.data?.alerts ?? [];
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Bell className="h-4 w-4 text-amber-300" />
        <span className="text-xs font-bold tracking-[0.2em]">ALERTS</span>
        <span className="text-[10px] text-muted-foreground">Messages from the bot when a price or study condition hits.</span>
        <button className={cx(btnGo, 'ml-auto')} onClick={() => setOpen(o => !o)}>{open ? <X className="h-3 w-3" /> : <Plus className="h-3 w-3" />}{open ? 'CLOSE' : 'NEW'}</button>
      </div>
      {open && (
        <div className="space-y-2 rounded-md border border-amber-400/30 bg-amber-500/[0.04] p-2.5">
          <label className="text-[9px] font-bold tracking-wider text-muted-foreground">SYMBOL<input className={cx(inputCls, 'w-24')} value={sym} onChange={e => setSym(e.target.value.toUpperCase())} /></label>
          <RuleBuilder value={cond} onChange={setCond} botId={botId} symbol={sym} />
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-[180px] flex-1 text-[9px] font-bold tracking-wider text-muted-foreground">MESSAGE<input className={inputCls} value={message} maxLength={280} placeholder="e.g. TSLA reclaimed VWAP" onChange={e => setMessage(e.target.value)} /></label>
            <select className={cx(inputCls, 'w-auto')} value={repeat} onChange={e => setRepeat(e.target.value as 'once' | 'always')}><option value="once">Ring once</option><option value="always">Repeat</option></select>
            {repeat === 'always' && <label className="text-[9px] font-bold tracking-wider text-muted-foreground">COOLDOWN MIN<input className={cx(inputCls, 'w-16')} value={cooldown} onChange={e => setCooldown(e.target.value.replace(/\D/g, ''))} /></label>}
            <button className={btnGo} disabled={a.addAlert.isPending || !sym} onClick={create}>SET ALERT</button>
          </div>
          {err && <p className="text-[11px] text-rose-300">{err}</p>}
        </div>
      )}
      {rows.length === 0 ? <Empty>No alerts yet.</Empty> : (
        <div className="grid gap-1 sm:grid-cols-2">
          {rows.map(al => (
            <div key={al.id} className={cx('rounded border px-2 py-1.5 text-[11px]', al.status === 'TRIGGERED' ? 'border-amber-400/40 bg-amber-500/[0.06]' : 'border-white/10 bg-white/[0.02]')}>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold">{al.symbol}</span>
                <Pill tone={al.status === 'ACTIVE' ? 'info' : al.status === 'TRIGGERED' ? 'warn' : 'muted'}>{al.status}</Pill>
                {al.repeat === 'always' && <Pill>REPEAT {al.cooldownMinutes}m</Pill>}
                <span className="ml-auto flex gap-1.5">
                  <button title={al.status === 'DISABLED' ? 'Enable' : 'Disable'} className="text-muted-foreground hover:text-foreground" onClick={() => a.setAlert.mutate({ id: al.id, status: al.status === 'DISABLED' ? 'ACTIVE' : 'DISABLED' })}>
                    {al.status === 'DISABLED' ? <Bell className="h-3.5 w-3.5" /> : <BellOff className="h-3.5 w-3.5" />}
                  </button>
                  <button title="Delete" className="text-muted-foreground hover:text-rose-300" onClick={() => a.deleteAlert.mutate(al.id)}><Trash2 className="h-3.5 w-3.5" /></button>
                </span>
              </div>
              <div className="truncate font-mono text-[10px] text-muted-foreground" title={ruleText(al.condition)}>{al.message || ruleText(al.condition)}</div>
              {al.lastTriggeredAt && <div className="text-[10px] text-amber-300/80">rang {al.triggerCount}× · last {new Date(al.lastTriggeredAt).toLocaleString()}</div>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Custom Rules strategy ───────────────────────────────────────────────────

export function CustomRulesPanel({ botId, symbol }: { botId: number; symbol: string }) {
  const q = useStrategies(botId);
  const a = useFieldActions(botId);
  const existing = q.data?.strategies.find(s => s.strategyType === 'custom_rules');
  const p = (existing?.parameters ?? {}) as Record<string, unknown>;
  const [watchlist, setWatchlist] = useState('');
  const [entry, setEntry] = useState<RuleGroup>(DEFAULT_GROUP);
  const [exitOn, setExitOn] = useState(true);
  const [exit, setExit] = useState<RuleGroup>({ match: 'any', rules: [{ left: { indicator: 'ema', period: 9 }, op: 'crosses_below', right: { indicator: 'ema', period: 21 } }] });
  const [dollars, setDollars] = useState('1000');
  const [tp, setTp] = useState('3');
  const [sl, setSl] = useState('2');
  const [brokerProtection, setBrokerProtection] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!existing) return;
    setWatchlist(((p.watchlist as string[]) ?? []).join(', '));
    if (p.entry) setEntry(p.entry as RuleGroup);
    setExitOn(!!p.exit);
    if (p.exit) setExit(p.exit as RuleGroup);
    if (p.dollarsPerTrade) setDollars(String(p.dollarsPerTrade));
    if (p.takeProfitPercent) setTp(String(p.takeProfitPercent));
    setSl(String(existing.stopLossPercent ?? 2));
    setBrokerProtection(p.brokerProtection !== false);
  }, [existing?.id]);

  const save = async (enabled: boolean) => {
    setErr(null); setSaved(false);
    try {
      await a.saveStrategy.mutateAsync({
        strategyType: 'custom_rules', enabled, stopLossPercent: Number(sl),
        parameters: {
          watchlist: watchlist.split(/[\s,]+/).filter(Boolean), entry, ...(exitOn ? { exit } : {}),
          dollarsPerTrade: Number(dollars) || undefined, takeProfitPercent: Number(tp) || undefined, brokerProtection,
        },
      });
      setSaved(true);
    } catch (e) { setErr((e as Error).message); }
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Wand2 className="h-4 w-4 text-violet-300" />
        <span className="text-xs font-bold tracking-[0.2em]">CUSTOM RULES STRATEGY</span>
        {existing && <Pill tone={existing.enabled ? 'good' : 'muted'}>{existing.enabled ? 'ARMED' : 'OFF'}</Pill>}
        {existing && <button className={cx(existing.enabled ? btnGhost : btnGo, 'ml-auto')} onClick={() => a.toggleStrategy.mutate({ id: existing.id, enabled: !existing.enabled })}>{existing.enabled ? 'DISARM' : 'ARM'}</button>}
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <div className="space-y-2">
          <label className="block text-[9px] font-bold tracking-wider text-muted-foreground">WATCHLIST<input className={inputCls} value={watchlist} placeholder="SPY, QQQ, AAPL" onChange={e => setWatchlist(e.target.value.toUpperCase())} /></label>
          <div className="text-[10px] font-bold tracking-wider text-emerald-300/80">BUY WHEN</div>
          <RuleBuilder value={entry} onChange={setEntry} botId={botId} symbol={symbol} />
        </div>
        <div className="space-y-2">
          <label className="flex items-center gap-2 text-[10px] font-bold tracking-wider text-rose-300/80"><input type="checkbox" checked={exitOn} onChange={e => setExitOn(e.target.checked)} />SELL WHEN (plus stops)</label>
          {exitOn && <RuleBuilder value={exit} onChange={setExit} botId={botId} symbol={symbol} />}
          <div className="grid grid-cols-3 gap-2">
            <label className="text-[9px] font-bold tracking-wider text-muted-foreground">$ / TRADE<input className={inputCls} value={dollars} onChange={e => setDollars(e.target.value)} /></label>
            <label className="text-[9px] font-bold tracking-wider text-emerald-300/80">TAKE PROFIT %<input className={inputCls} value={tp} onChange={e => setTp(e.target.value)} /></label>
            <label className="text-[9px] font-bold tracking-wider text-rose-300/80">STOP %<input className={inputCls} value={sl} onChange={e => setSl(e.target.value)} /></label>
          </div>
          <label className="flex items-center gap-2 text-[10px] text-muted-foreground"><input type="checkbox" checked={brokerProtection} onChange={e => setBrokerProtection(e.target.checked)} />Hold stop + target at Schwab too (live mode)</label>
          <div className="flex gap-2">
            <button className={cx(btnGhost, 'flex-1')} disabled={a.saveStrategy.isPending} onClick={() => save(existing?.enabled ?? false)}>SAVE</button>
            {!existing?.enabled && <button className={cx(btnGo, 'flex-1')} disabled={a.saveStrategy.isPending} onClick={() => save(true)}>SAVE & ARM</button>}
          </div>
          {err && <p className="text-[11px] text-rose-300">{err}</p>}
          {saved && <p className="text-[11px] text-emerald-300">Saved.</p>}
        </div>
      </div>
    </div>
  );
}
