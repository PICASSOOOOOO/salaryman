// THE FIELD — positions, working orders, performance, activity and the watchlist.
import { useMemo, useState } from 'react';
import { Area, AreaChart, Bar, BarChart, Cell, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Activity, ListOrdered, Plus, ShieldCheck, Target, X } from 'lucide-react';
import { useOrders, useFieldActions, usd, px, pct, tone, type FieldSummary, type Quote, type DataSource } from './api';
import { Empty, Pill, Stat, cx, inputCls } from './ui';

export function PositionsPanel({ positions, onPick }: { positions: FieldSummary['openPositions']; onPick: (s: string) => void }) {
  if (!positions.length) return <Empty>No open positions.</Empty>;
  return (
    <table className="w-full text-[11px]">
      <thead className="text-[9px] tracking-wider text-muted-foreground">
        <tr className="border-b border-white/10 text-left">
          <th className="py-1">SYMBOL</th><th>SIDE</th><th className="text-right">QTY</th><th className="text-right">ENTRY</th><th className="text-right">LAST</th>
          <th className="text-right">P&L</th><th className="hidden text-right md:table-cell">STOP</th><th className="hidden text-right md:table-cell">TARGET</th><th className="hidden lg:table-cell">STRATEGY</th><th />
        </tr>
      </thead>
      <tbody>
        {positions.map(p => {
          // How far price has travelled from the stop to the target (0 → 1).
          const prog = p.stopPrice && p.targetPrice && p.lastPrice ? Math.max(0, Math.min(1, (p.lastPrice - p.stopPrice) / (p.targetPrice - p.stopPrice))) : null;
          return (
            <tr key={p.id} className="border-b border-white/5 hover:bg-white/[0.03]">
              <td className="py-1"><button className="font-mono font-bold hover:text-emerald-300" onClick={() => onPick(p.symbol)}>{p.symbol}</button></td>
              <td className={p.side === 'BUY' ? 'text-emerald-300' : 'text-rose-300'}>{p.side}</td>
              <td className="text-right font-mono">{p.quantity}</td>
              <td className="text-right font-mono">{px(p.entryPrice)}</td>
              <td className="text-right font-mono">{px(p.lastPrice)}</td>
              <td className={cx('text-right font-mono', tone(p.unrealizedPnl))}>{usd(p.unrealizedPnl, true)}</td>
              <td className="hidden text-right font-mono text-rose-300/80 md:table-cell">{px(p.stopPrice)}</td>
              <td className="hidden text-right font-mono text-emerald-300/80 md:table-cell">
                {px(p.targetPrice)}
                {prog !== null && <div className="ml-auto mt-0.5 h-1 w-16 overflow-hidden rounded bg-rose-500/30"><div className="h-full bg-emerald-400" style={{ width: `${prog * 100}%` }} /></div>}
              </td>
              <td className="hidden text-muted-foreground lg:table-cell">{p.strategyType}</td>
              <td className="text-right">
                {p.brokerProtected && <span title="Stop and target held at Schwab"><ShieldCheck className="inline h-3.5 w-3.5 text-emerald-400" /></span>}
                {p.isPaper && <Pill>PAPER</Pill>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export function OrdersPanel({ botId }: { botId: number }) {
  const q = useOrders(botId);
  const a = useFieldActions(botId);
  const [filter, setFilter] = useState<'WORKING' | 'ALL'>('WORKING');
  const rows = (q.data?.orders ?? []).filter(o => filter === 'ALL' || o.status === 'WORKING');
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <ListOrdered className="h-4 w-4 text-emerald-300" />
        <span className="text-xs font-bold tracking-[0.2em]">ORDERS</span>
        <div className="ml-auto flex gap-1">
          {(['WORKING', 'ALL'] as const).map(f => <button key={f} onClick={() => setFilter(f)} className={cx('rounded px-2 py-0.5 text-[9px] font-bold', filter === f ? 'bg-emerald-500/20 text-emerald-300' : 'text-muted-foreground')}>{f}</button>)}
        </div>
      </div>
      {!rows.length ? <Empty>{filter === 'WORKING' ? 'No working orders.' : 'No orders yet.'}</Empty> : rows.map(o => (
        <div key={o.id} className="flex flex-wrap items-center gap-2 rounded border border-white/10 bg-white/[0.02] px-2 py-1.5 text-[11px]">
          <Pill tone={o.status === 'WORKING' ? 'info' : o.status === 'FILLED' ? 'good' : o.status === 'REJECTED' ? 'bad' : 'muted'}>{o.status}</Pill>
          {o.isPaper ? <Pill>PAPER</Pill> : <Pill tone="bad">LIVE</Pill>}
          {o.source !== 'manual' && <Pill tone="info">{o.source.toUpperCase()}</Pill>}
          <span className="min-w-0 flex-1 truncate font-mono" title={o.description}>{o.description}</span>
          {o.fills.length > 0 && <span className="text-[10px] text-emerald-300">{o.fills.length} fill{o.fills.length > 1 ? 's' : ''}: {o.fills.map(f => `${f.side} ${f.quantity} @ ${px(f.price)}`).join(', ')}</span>}
          {o.error && <span className="text-[10px] text-amber-300">{o.error}</span>}
          {o.status === 'WORKING' && <button title="Cancel every working part" className="text-muted-foreground hover:text-rose-300" disabled={a.cancelOrder.isPending} onClick={() => a.cancelOrder.mutate(o.id)}><X className="h-3.5 w-3.5" /></button>}
        </div>
      ))}
    </div>
  );
}

export function PerformancePanel({ s }: { s: FieldSummary }) {
  const curve = s.equityCurve.map((p, i) => ({ i, ...p, label: new Date(p.at).toLocaleDateString() }));
  const strat = Object.entries(s.pnl.byStrategy).map(([k, v]) => ({ name: k.replace(/_/g, ' '), pnl: v.pnl, trades: v.trades, wr: v.trades ? Math.round((v.wins / v.trades) * 100) : 0 }));
  const up = (curve[curve.length - 1]?.cumulative ?? 0) >= 0;
  return (
    <div className="grid h-full gap-3 lg:grid-cols-[1fr_300px]">
      <div className="flex min-h-[200px] flex-col">
        <div className="mb-1 flex items-center gap-2 text-[10px] font-bold tracking-[0.18em] text-muted-foreground"><Target className="h-3 w-3" />EQUITY CURVE (realized)</div>
        {curve.length < 2 ? <Empty>The curve appears after a couple of closed trades.</Empty> : (
          <div className="flex-1">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={curve} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="fieldEq" x1="0" x2="0" y1="0" y2="1">
                    <stop offset="0%" stopColor={up ? '#34d399' : '#fb7185'} stopOpacity={0.45} />
                    <stop offset="100%" stopColor={up ? '#34d399' : '#fb7185'} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <XAxis dataKey="label" tick={{ fontSize: 9, fill: '#94a3b8' }} minTickGap={30} tickLine={false} />
                <YAxis tick={{ fontSize: 9, fill: '#94a3b8' }} tickFormatter={(v: number) => `$${v}`} width={48} tickLine={false} axisLine={false} />
                <ReferenceLine y={0} stroke="rgba(255,255,255,0.2)" />
                <Tooltip contentStyle={{ background: 'rgba(2,6,23,0.95)', border: '1px solid rgba(255,255,255,0.12)', fontSize: 11 }}
                  formatter={(v: number, n: string) => [usd(v, true), n === 'cumulative' ? 'Total' : n]} labelFormatter={(_l, p) => { const r = p?.[0]?.payload as { symbol?: string; pnl?: number; label?: string } | undefined; return r ? `${r.label} · ${r.symbol} ${usd(r.pnl, true)}` : ''; }} />
                <Area type="monotone" dataKey="cumulative" stroke={up ? '#34d399' : '#fb7185'} fill="url(#fieldEq)" strokeWidth={1.5} isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-1.5">
          <Stat label="TOTAL REALIZED" value={usd(s.pnl.total, true)} valueClass={tone(s.pnl.total)} />
          <Stat label="WIN RATE" value={s.pnl.winRate === null ? '—' : `${s.pnl.winRate}%`} sub={`${s.pnl.closedTrades} closed`} />
          <Stat label="AVG WIN" value={usd(s.pnl.avgWin)} valueClass="text-emerald-400" />
          <Stat label="AVG LOSS" value={usd(s.pnl.avgLoss)} valueClass="text-rose-400" />
        </div>
        {strat.length > 0 && (
          <div className="h-36">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={strat} layout="vertical" margin={{ left: 0, right: 8 }}>
                <XAxis type="number" hide /><YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 9, fill: '#94a3b8' }} tickLine={false} axisLine={false} />
                <Tooltip contentStyle={{ background: 'rgba(2,6,23,0.95)', border: '1px solid rgba(255,255,255,0.12)', fontSize: 11 }} formatter={(v: number, _n, p) => [`${usd(v, true)} · ${(p?.payload as { trades: number; wr: number }).trades} trades · ${(p?.payload as { wr: number }).wr}% wins`, 'P&L']} />
                <Bar dataKey="pnl" isAnimationActive={false}>{strat.map(d => <Cell key={d.name} fill={d.pnl >= 0 ? '#34d399' : '#fb7185'} />)}</Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}

export function ActivityFeed({ items }: { items: FieldSummary['activity'] }) {
  if (!items.length) return <Empty>Activity shows up here as the bot works.</Empty>;
  const c = { good: 'bg-emerald-400', bad: 'bg-rose-400', warn: 'bg-amber-400', info: 'bg-sky-400' };
  return (
    <ol className="relative space-y-1.5 border-l border-white/10 pl-3">
      {items.map((e, i) => (
        <li key={i} className="relative text-[11px]">
          <span className={cx('absolute -left-[15px] top-1.5 h-1.5 w-1.5 rounded-full', c[e.tone])} />
          <span className="mr-2 font-mono text-[10px] text-muted-foreground">{new Date(e.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
          <span className="mr-1.5 text-[9px] font-bold uppercase tracking-wider text-muted-foreground">{e.kind}</span>
          {e.text}
        </li>
      ))}
    </ol>
  );
}

export function Watchlist({ symbols, quotes, source, selected, onSelect, onAdd, onRemove }: {
  symbols: string[]; quotes: Record<string, Quote>; source?: DataSource; selected: string;
  onSelect: (s: string) => void; onAdd: (s: string) => void; onRemove: (s: string) => void;
}) {
  const [add, setAdd] = useState('');
  const rows = useMemo(() => symbols.map(s => ({ s, q: quotes[s] })), [symbols, quotes]);
  return (
    <div className="flex h-full flex-col">
      <form className="mb-2 flex gap-1" onSubmit={e => { e.preventDefault(); const v = add.trim().toUpperCase(); if (v) onAdd(v); setAdd(''); }}>
        <input className={inputCls} value={add} placeholder="Add symbol" onChange={e => setAdd(e.target.value.toUpperCase())} />
        <button className="rounded border border-white/15 px-2 text-muted-foreground hover:text-emerald-300"><Plus className="h-3.5 w-3.5" /></button>
      </form>
      <div className="min-h-0 flex-1 space-y-0.5 overflow-auto">
        {rows.map(({ s, q }) => (
          <div key={s} onClick={() => onSelect(s)} role="button"
            className={cx('group flex cursor-pointer items-center gap-2 rounded px-2 py-1.5', selected === s ? 'bg-emerald-500/15 ring-1 ring-emerald-400/40' : 'hover:bg-white/[0.04]')}>
            <span className="w-14 font-mono text-xs font-bold">{s}</span>
            <span className="flex-1 text-right font-mono text-xs tabular-nums">{px(q?.lastPrice)}</span>
            <span className={cx('w-16 text-right font-mono text-[10px] tabular-nums', tone(q?.percentChange))}>{pct(q?.percentChange)}</span>
            <button className="invisible text-muted-foreground hover:text-rose-300 group-hover:visible" onClick={e => { e.stopPropagation(); onRemove(s); }}><X className="h-3 w-3" /></button>
          </div>
        ))}
      </div>
      {source && source !== 'broker' && <div className="mt-1 text-[9px] text-muted-foreground"><Activity className="mr-1 inline h-3 w-3" />{source === 'synthetic' ? 'Simulated quotes. Connect Schwab or a data provider for real prices.' : 'Quotes from your data provider.'}</div>}
    </div>
  );
}
