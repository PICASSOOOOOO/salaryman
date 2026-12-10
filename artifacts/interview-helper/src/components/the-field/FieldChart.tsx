// THE FIELD — price chart: candles, EMA 9/21, VWAP, opening range, position levels.
import { useMemo, useState } from 'react';
import {
  Bar, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { CandlestickChart, Layers } from 'lucide-react';
import { useCandles, px, type OpenPosition } from './api';
import { emaSeries, rsiLast, timeLabel, vwapSeries } from './indicators';
import { Panel, Pill, Empty, cx } from './ui';

type Row = {
  t: number; label: string; open: number; high: number; low: number; close: number; volume: number;
  range: [number, number]; ema9: number | null; ema21: number | null; vwap: number | null;
};

// Draws one candle inside the [low, high] bar recharts gives us.
function CandleShape(props: { x?: number; y?: number; width?: number; height?: number; payload?: Row }) {
  const { x = 0, y = 0, width = 0, height = 0, payload } = props;
  if (!payload) return null;
  const { open, close, high, low } = payload;
  const span = high - low || 1;
  const yOf = (v: number) => y + ((high - v) / span) * height;
  const up = close >= open;
  const color = up ? '#34d399' : '#fb7185';
  const bodyTop = yOf(Math.max(open, close));
  const bodyH = Math.max(1, Math.abs(yOf(open) - yOf(close)));
  const cxm = x + width / 2;
  const bw = Math.max(1, width * 0.7);
  return (
    <g>
      <line x1={cxm} x2={cxm} y1={y} y2={y + height} stroke={color} strokeWidth={1} />
      <rect x={cxm - bw / 2} y={bodyTop} width={bw} height={bodyH} fill={up ? color : color} fillOpacity={up ? 0.85 : 0.9} stroke={color} />
    </g>
  );
}

export function FieldChart({ botId, symbol, positions }: { botId: number; symbol: string; positions: OpenPosition[] }) {
  const [range, setRange] = useState<'intraday' | 'daily'>('intraday');
  const [show, setShow] = useState({ ema: true, vwap: true, or: true, levels: true });
  const q = useCandles(botId, symbol, range);
  const intraday = range === 'intraday' && q.data?.source === 'broker';

  const rows: Row[] = useMemo(() => {
    const c = q.data?.candles ?? [];
    const closes = c.map(k => k.close);
    const e9 = emaSeries(closes, 9), e21 = emaSeries(closes, 21);
    const vw = intraday ? vwapSeries(c) : c.map(() => null);
    return c.map((k, i) => ({
      t: k.datetime, label: timeLabel(k.datetime, intraday), open: k.open, high: k.high, low: k.low, close: k.close, volume: k.volume,
      range: [k.low, k.high], ema9: e9[i], ema21: e21[i], vwap: vw[i],
    }));
  }, [q.data, intraday]);

  const mine = positions.filter(p => p.symbol === symbol && p.assetType !== 'OPTION');
  const [lo, hi] = useMemo(() => {
    if (!rows.length) return [0, 1];
    let a = Math.min(...rows.map(r => r.low)), b = Math.max(...rows.map(r => r.high));
    if (show.levels) for (const p of mine) for (const v of [p.stopPrice, p.targetPrice]) if (v) { a = Math.min(a, v); b = Math.max(b, v); }
    const pad = (b - a) * 0.06 || 1;
    return [a - pad, b + pad];
  }, [rows, mine, show.levels]);

  const last = rows[rows.length - 1];
  const first = rows[0];
  const chg = last && first ? ((last.close - first.open) / first.open) * 100 : null;
  const rsi = rsiLast(rows.map(r => r.close));
  const or = q.data?.openingRange;

  const toggle = (k: keyof typeof show) => setShow(s => ({ ...s, [k]: !s[k] }));
  const src = q.data?.source;

  return (
    <Panel
      title={`CHART · ${symbol || '—'}`}
      icon={<CandlestickChart className="h-3 w-3" />}
      bodyClassName="p-2 flex flex-col"
      right={
        <div className="flex items-center gap-1">
          {(['intraday', 'daily'] as const).map(r => (
            <button key={r} onClick={() => setRange(r)} className={cx('rounded px-1.5 py-0.5 text-[9px] font-bold tracking-wider', range === r ? 'bg-emerald-500/20 text-emerald-300' : 'text-muted-foreground hover:text-foreground')}>
              {r === 'intraday' ? '5M' : '1D'}
            </button>
          ))}
          <span className="mx-1 h-3 w-px bg-white/15" />
          <Layers className="h-3 w-3 text-muted-foreground" />
          {(['ema', 'vwap', 'or', 'levels'] as const).map(k => (
            <button key={k} onClick={() => toggle(k)} className={cx('rounded px-1 py-0.5 text-[9px] font-bold uppercase', show[k] ? 'text-sky-300' : 'text-muted-foreground/50')}>{k}</button>
          ))}
        </div>
      }
    >
      <div className="mb-1 flex flex-wrap items-center gap-2 px-1">
        <span className="font-mono text-lg font-semibold tabular-nums">{last ? px(last.close) : '—'}</span>
        {chg !== null && <span className={cx('font-mono text-xs', chg >= 0 ? 'text-emerald-400' : 'text-rose-400')}>{chg >= 0 ? '▲' : '▼'} {Math.abs(chg).toFixed(2)}%</span>}
        {rsi !== null && <Pill tone={rsi > 70 ? 'warn' : rsi < 30 ? 'info' : 'muted'}>RSI {rsi.toFixed(0)}</Pill>}
        {q.data?.setups?.map(s => <Pill key={s} tone="good">{s.replace(/_/g, ' ')}</Pill>)}
        {src && src !== 'broker' && <Pill tone={src === 'synthetic' ? 'warn' : 'muted'}>{src === 'synthetic' ? 'SIMULATED DATA' : 'PROVIDER DATA'}</Pill>}
        {range === 'intraday' && src && src !== 'broker' && <span className="text-[10px] text-muted-foreground">5-minute bars need Schwab connected; showing daily.</span>}
      </div>
      <div className="min-h-[220px] flex-1">
        {q.isLoading ? <Empty>Loading chart…</Empty> : q.isError ? <Empty>{(q.error as Error).message}</Empty> : !rows.length ? <Empty>No price data for {symbol}.</Empty> : (
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
              <XAxis dataKey="label" tick={{ fontSize: 9, fill: '#94a3b8' }} minTickGap={28} tickLine={false} axisLine={{ stroke: 'rgba(255,255,255,0.1)' }} />
              <YAxis domain={[lo, hi]} orientation="right" tick={{ fontSize: 9, fill: '#94a3b8' }} tickFormatter={(v: number) => px(v)} width={52} tickLine={false} axisLine={false} />
              <Tooltip
                contentStyle={{ background: 'rgba(2,6,23,0.95)', border: '1px solid rgba(255,255,255,0.12)', fontSize: 11 }}
                formatter={(value: unknown, name: string) => (name === 'range' ? null : [px(value as number), name.toUpperCase()])}
                labelFormatter={(l: string, p) => {
                  const r = (p?.[0]?.payload as Row | undefined);
                  return r ? `${l} · O ${px(r.open)} H ${px(r.high)} L ${px(r.low)} C ${px(r.close)}` : l;
                }}
              />
              {show.or && or && intraday && <ReferenceArea y1={or.low} y2={or.high} fill="#38bdf8" fillOpacity={0.08} stroke="#38bdf8" strokeOpacity={0.4} strokeDasharray="3 3" label={{ value: 'OPENING RANGE', fill: '#7dd3fc', fontSize: 9, position: 'insideTopLeft' }} />}
              <Bar dataKey="range" shape={<CandleShape />} isAnimationActive={false} />
              {show.ema && <Line dataKey="ema9" dot={false} stroke="#fbbf24" strokeWidth={1.2} isAnimationActive={false} connectNulls />}
              {show.ema && <Line dataKey="ema21" dot={false} stroke="#a78bfa" strokeWidth={1.2} isAnimationActive={false} connectNulls />}
              {show.vwap && intraday && <Line dataKey="vwap" dot={false} stroke="#38bdf8" strokeDasharray="4 3" strokeWidth={1.2} isAnimationActive={false} connectNulls />}
              {show.levels && mine.map(p => [
                <ReferenceLine key={`e${p.id}`} y={p.entryPrice} stroke="#e2e8f0" strokeDasharray="2 2" label={{ value: `ENTRY ${px(p.entryPrice)}`, fill: '#e2e8f0', fontSize: 9, position: 'insideLeft' }} />,
                p.stopPrice ? <ReferenceLine key={`s${p.id}`} y={p.stopPrice} stroke="#fb7185" label={{ value: `STOP ${px(p.stopPrice)}`, fill: '#fda4af', fontSize: 9, position: 'insideLeft' }} /> : null,
                p.targetPrice ? <ReferenceLine key={`t${p.id}`} y={p.targetPrice} stroke="#34d399" label={{ value: `TARGET ${px(p.targetPrice)}`, fill: '#6ee7b7', fontSize: 9, position: 'insideLeft' }} /> : null,
              ])}
            </ComposedChart>
          </ResponsiveContainer>
        )}
      </div>
      <div className="mt-1 flex gap-3 px-1 text-[9px] text-muted-foreground">
        {show.ema && <><span className="text-amber-300">— EMA 9</span><span className="text-violet-300">— EMA 21</span></>}
        {show.vwap && intraday && <span className="text-sky-300">- - VWAP</span>}
      </div>
    </Panel>
  );
}
