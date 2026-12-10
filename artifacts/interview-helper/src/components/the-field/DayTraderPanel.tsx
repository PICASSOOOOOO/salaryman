// THE FIELD — Day Trader: live pipeline per symbol, risk usage, session timeline and settings.
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Crosshair, Power, Save, Settings2 } from 'lucide-react';
import { useDayTrader, useFieldActions, usd, px, hhmm, type DayTraderConfig } from './api';
import { Empty, Gauge, Pill, SessionTimeline, StageChip, btnGhost, btnGo, inputCls, cx } from './ui';

const SETUPS = ['breakout_20d', 'bull_flag', 'reclaim_ma20', 'oversold', 'oversold_bounce'];
const STAGES = [['setup', 'SCAN'], ['entry', 'ENTRY'], ['plan', 'PLAN'], ['size', 'SIZE'], ['risk', 'RISK']] as const;

type Form = Omit<DayTraderConfig, 'watchlist' | 'blocked' | 'levels'> & { watchlist: string; blocked: string };

function toForm(c: Partial<DayTraderConfig>): Form {
  return {
    setup: c.setup ?? 'orb', orMinutes: c.orMinutes ?? 15, minVolumeX: c.minVolumeX ?? 0, stop: c.stop ?? 'or-mid', targetR: c.targetR ?? 2,
    budget: c.budget, cashBufferPct: c.cashBufferPct ?? 10, maxPositionPct: c.maxPositionPct ?? 75, maxOrderUsd: c.maxOrderUsd ?? 4000,
    minOrderUsd: c.minOrderUsd ?? 5, maxLossPerTradeUsd: c.maxLossPerTradeUsd ?? 50, maxDailyLossUsd: c.maxDailyLossUsd ?? 150,
    maxTradesPerDay: c.maxTradesPerDay ?? 3, maxOrdersPerDay: c.maxOrdersPerDay ?? 10, minRewardRisk: c.minRewardRisk ?? 1,
    noEntriesBefore: c.noEntriesBefore ?? '09:45', noEntriesAfter: c.noEntriesAfter ?? '15:30', flatBy: c.flatBy ?? '15:55',
    requireDailySetup: c.requireDailySetup ?? [], watchlist: (c.watchlist ?? ['SPY', 'QQQ', 'TSLA', 'NVDA']).join(', '), blocked: (c.blocked ?? []).join(', '),
  };
}

export function DayTraderPanel({ botId, onPickSymbol }: { botId: number; onPickSymbol: (s: string) => void }) {
  const q = useDayTrader(botId);
  const a = useFieldActions(botId);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<Form>(toForm({}));
  const [err, setErr] = useState<string | null>(null);
  const d = q.data;

  useEffect(() => {
    if (!d) return;
    if (d.configured && 'config' in d) setForm(toForm(d.config));
    else if (!d.configured) { setForm(toForm(d.defaults)); setEditing(true); }
  }, [d && d.configured && 'config' in d ? d.checkedAt : d?.configured]);

  const save = async (enabled: boolean) => {
    setErr(null);
    const list = (s: string) => s.split(/[\s,]+/).map(x => x.trim().toUpperCase()).filter(Boolean);
    const parameters = { ...form, watchlist: list(form.watchlist), blocked: list(form.blocked), budget: form.budget || undefined };
    try { await a.saveStrategy.mutateAsync({ strategyType: 'day_trader', enabled, parameters }); setEditing(false); }
    catch (e) { setErr((e as Error).message); }
  };
  const f = <K extends keyof Form>(k: K) => (v: Form[K]) => setForm(s => ({ ...s, [k]: v }));
  const numIn = (k: keyof Form, label: string, step = '1') => (
    <label className="block text-[9px] font-bold tracking-wider text-muted-foreground">{label}
      <input className={inputCls} type="number" step={step} value={(form[k] as number | undefined) ?? ''} onChange={e => f(k)((e.target.value === '' ? undefined : Number(e.target.value)) as never)} />
    </label>
  );

  if (q.isLoading) return <Empty>Loading the day trader…</Empty>;
  if (q.isError) return <Empty>{(q.error as Error).message}</Empty>;

  const live = d && d.configured && 'preview' in d ? d : null;
  const p = live?.preview;

  return (
    <div className="grid h-full gap-3 lg:grid-cols-[1fr_320px]">
      <div className="min-w-0 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Crosshair className="h-4 w-4 text-emerald-300" />
          <span className="text-xs font-bold tracking-[0.2em]">OPENING-RANGE BREAKOUT</span>
          {live && <Pill tone={live.strategy.enabled ? 'good' : 'muted'}>{live.strategy.enabled ? 'ARMED' : 'OFF'}</Pill>}
          {live?.strategy.killSwitch && <Pill tone="bad">KILL SWITCH</Pill>}
          {p && <Pill tone={p.session.window.ok ? 'good' : 'muted'}>{p.session.window.ok ? 'ENTRY WINDOW OPEN' : p.session.window.reason?.toUpperCase()}</Pill>}
          {p?.session.earlyClose && <Pill tone="warn">EARLY CLOSE 1:00 PM</Pill>}
          {live && !live.schwabConnected && <Pill tone="warn">CONNECT SCHWAB FOR LIVE BARS</Pill>}
          <div className="ml-auto flex gap-1">
            {live && <button className={live.strategy.enabled ? btnGhost : btnGo} onClick={() => a.toggleStrategy.mutate({ id: live.strategy.id, enabled: !live.strategy.enabled })}><Power className="h-3 w-3" />{live.strategy.enabled ? 'DISARM' : 'ARM'}</button>}
            <button className={btnGhost} onClick={() => setEditing(e => !e)}><Settings2 className="h-3 w-3" />SETTINGS</button>
          </div>
        </div>

        {d && d.configured && 'error' in d && <p className="text-xs text-rose-300">Settings need fixing: {d.error}</p>}

        {p && (
          <SessionTimeline nowMin={p.session.nowMin} orMinutes={live!.config.orMinutes} entriesFrom={p.session.entriesFrom} entriesUntil={p.session.entriesUntil} flatBy={p.session.flatBy} closeMin={p.session.closeMin} />
        )}

        {p ? (
          <div className="space-y-1.5">
            {p.symbols.map((s, i) => (
              <motion.div key={s.symbol} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.03 }}
                className={cx('rounded-md border p-2', s.stages.risk.state === 'pass' ? 'border-emerald-400/50 bg-emerald-500/[0.06] shadow-[0_0_20px_-8px_rgba(52,211,153,0.7)]' : 'border-white/10 bg-white/[0.02]')}>
                <div className="mb-1.5 flex items-center gap-2">
                  <button onClick={() => onPickSymbol(s.symbol)} className="font-mono text-sm font-bold hover:text-emerald-300">{s.symbol}</button>
                  <span className="font-mono text-xs text-muted-foreground">{px(s.lastPrice)}</span>
                  {s.entered && <Pill tone="info">ENTERED TODAY</Pill>}
                  {s.stages.entry.distancePct !== undefined && s.stages.entry.state === 'wait' && (
                    <span className="ml-auto font-mono text-[10px] text-amber-300">{s.stages.entry.distancePct > 0 ? `${s.stages.entry.distancePct.toFixed(2)}% to break $${px(s.stages.entry.level)}` : 'above level, waiting for a close'}</span>
                  )}
                  {s.stages.plan.stop !== undefined && (
                    <span className="ml-auto font-mono text-[10px]"><span className="text-rose-300">stop {px(s.stages.plan.stop)}</span> · <span className="text-emerald-300">target {px(s.stages.plan.target)}</span>{s.stages.size.shares ? ` · ${s.stages.size.shares} sh · max loss ${usd(s.stages.size.maxLossUsd)}` : ''}</span>
                  )}
                </div>
                <div className="flex gap-1">
                  {STAGES.map(([k, label]) => <StageChip key={k} label={label} state={s.stages[k].state} note={s.stages[k].note} />)}
                </div>
                {s.stages.risk.blocks && s.stages.risk.blocks.length > 1 && (
                  <ul className="mt-1 list-inside list-disc text-[10px] text-rose-300/90">{s.stages.risk.blocks.slice(1).map(b => <li key={b}>{b}</li>)}</ul>
                )}
              </motion.div>
            ))}
            <p className="text-[10px] text-muted-foreground">Live preview, refreshed every 30 seconds. It places nothing. When armed, the bot runs these same checks on every 5-minute scan and trades only on a full PASS. Last check {live ? new Date(live.checkedAt).toLocaleTimeString() : '—'}.</p>
          </div>
        ) : !editing && <Empty>Set up the day trader to see its live pipeline.</Empty>}
      </div>

      <div className="space-y-3">
        {p && (
          <div className="space-y-2.5 rounded-md border border-white/10 bg-white/[0.02] p-3">
            <div className="text-[10px] font-bold tracking-[0.18em] text-muted-foreground">TODAY'S RISK BUDGET</div>
            <Gauge label="MAX LOSS USED" used={p.usage.lossUsed} max={p.usage.maxDailyLoss} unit="$" />
            <Gauge label="TRADES" used={p.usage.trades} max={p.usage.maxTrades} />
            <div className="grid grid-cols-2 gap-2 text-[10px]">
              <div><span className="text-muted-foreground">Budget</span><div className="font-mono">{usd(p.budgetUsd)}</div></div>
              <div><span className="text-muted-foreground">Max loss / trade</span><div className="font-mono">{usd(live!.config.maxLossPerTradeUsd)}</div></div>
              <div><span className="text-muted-foreground">Stop · target</span><div className="font-mono">{live!.config.stop} · {live!.config.targetR}R</div></div>
              <div><span className="text-muted-foreground">Window</span><div className="font-mono">{p.session.entriesFrom != null ? hhmm(p.session.entriesFrom) : '—'}–{p.session.entriesUntil != null ? hhmm(p.session.entriesUntil) : '—'}</div></div>
            </div>
          </div>
        )}

        {editing && (
          <div className="space-y-2 rounded-md border border-emerald-400/30 bg-emerald-500/[0.04] p-3">
            <div className="text-[10px] font-bold tracking-[0.18em] text-emerald-300">SETTINGS</div>
            <label className="block text-[9px] font-bold tracking-wider text-muted-foreground">WATCHLIST (up to 25)
              <input className={inputCls} value={form.watchlist} onChange={e => f('watchlist')(e.target.value)} />
            </label>
            <div className="grid grid-cols-2 gap-2">
              {numIn('budget', 'BUDGET $')}
              {numIn('maxLossPerTradeUsd', 'MAX LOSS / TRADE $')}
              {numIn('maxDailyLossUsd', 'MAX DAILY LOSS $')}
              {numIn('maxTradesPerDay', 'TRADES / DAY')}
              <label className="block text-[9px] font-bold tracking-wider text-muted-foreground">STOP
                <select className={inputCls} value={form.stop} onChange={e => f('stop')(e.target.value)}>
                  {['or-mid', 'or-low', 'pct:1', 'pct:2', 'atr:1', 'atr:1.5', 'atr:2'].map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </label>
              {numIn('targetR', 'TARGET (R)', '0.5')}
              {numIn('orMinutes', 'OPENING RANGE MIN', '5')}
              {numIn('minVolumeX', 'MIN VOLUME ×', '0.1')}
              {numIn('cashBufferPct', 'CASH BUFFER %')}
              {numIn('maxPositionPct', 'MAX POSITION %')}
              {numIn('maxOrderUsd', 'MAX ORDER $')}
              {numIn('minRewardRisk', 'MIN REWARD:RISK', '0.1')}
              <label className="block text-[9px] font-bold tracking-wider text-muted-foreground">NO ENTRIES BEFORE<input className={inputCls} value={form.noEntriesBefore ?? ''} onChange={e => f('noEntriesBefore')(e.target.value || null)} /></label>
              <label className="block text-[9px] font-bold tracking-wider text-muted-foreground">NO ENTRIES AFTER<input className={inputCls} value={form.noEntriesAfter ?? ''} onChange={e => f('noEntriesAfter')(e.target.value || null)} /></label>
              <label className="block text-[9px] font-bold tracking-wider text-muted-foreground">FLAT BY (ET)<input className={inputCls} value={form.flatBy} onChange={e => f('flatBy')(e.target.value)} /></label>
              <label className="block text-[9px] font-bold tracking-wider text-muted-foreground">BLOCKED<input className={inputCls} value={form.blocked} onChange={e => f('blocked')(e.target.value)} /></label>
            </div>
            <div className="text-[9px] font-bold tracking-wider text-muted-foreground">ONLY TRADE DAILY SETUPS (optional)</div>
            <div className="flex flex-wrap gap-1">
              {SETUPS.map(s => {
                const on = form.requireDailySetup.includes(s);
                return <button key={s} onClick={() => f('requireDailySetup')(on ? form.requireDailySetup.filter(x => x !== s) : [...form.requireDailySetup, s])}
                  className={cx('rounded border px-1.5 py-0.5 text-[9px]', on ? 'border-emerald-400/50 text-emerald-300' : 'border-white/15 text-muted-foreground')}>{s.replace(/_/g, ' ')}</button>;
              })}
            </div>
            {err && <p className="text-[11px] text-rose-300">{err}</p>}
            <div className="flex gap-2">
              <button className={cx(btnGhost, 'flex-1')} disabled={a.saveStrategy.isPending} onClick={() => save(live?.strategy.enabled ?? false)}><Save className="h-3 w-3" />SAVE</button>
              {!live?.strategy.enabled && <button className={cx(btnGo, 'flex-1')} disabled={a.saveStrategy.isPending} onClick={() => save(true)}><Power className="h-3 w-3" />SAVE & ARM</button>}
            </div>
            <p className="text-[10px] text-muted-foreground">Starts in paper mode. Losses are measured at the stop; a fast market can fill past it.</p>
          </div>
        )}
      </div>
    </div>
  );
}
