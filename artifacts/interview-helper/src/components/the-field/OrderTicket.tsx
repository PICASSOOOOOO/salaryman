// THE FIELD — order ticket with a confirm-before-send preview.
import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Send, ShieldCheck, X } from 'lucide-react';
import { useFieldActions, px, type Duration, type OrderSide, type OrderType, type Session, type TicketBody, type Quote } from './api';
import { Panel, Pill, btnGhost, btnGo, btnBad, inputCls, cx } from './ui';

const TYPES: OrderType[] = ['MARKET', 'LIMIT', 'STOP', 'STOP_LIMIT', 'TRAILING_STOP', 'TRAILING_STOP_LIMIT', 'MARKET_ON_CLOSE', 'LIMIT_ON_CLOSE'];
const SIDES: OrderSide[] = ['BUY', 'SELL', 'SELL_SHORT', 'BUY_TO_COVER'];
const DURATIONS: Duration[] = ['DAY', 'GOOD_TILL_CANCEL', 'FILL_OR_KILL', 'IMMEDIATE_OR_CANCEL'];
const SESSIONS: Session[] = ['NORMAL', 'AM', 'PM', 'SEAMLESS'];
const num = (s: string) => (s.trim() === '' ? undefined : Number(s));

export function OrderTicket({ botId, symbol, quote, isLive, canTrade, killSwitch }: {
  botId: number; symbol: string; quote?: Quote; isLive: boolean; canTrade: boolean; killSwitch: boolean;
}) {
  const a = useFieldActions(botId);
  const [mode, setMode] = useState<'single' | 'bracket'>('bracket');
  const [side, setSide] = useState<OrderSide>('BUY');
  const [type, setType] = useState<OrderType>('MARKET');
  const [qty, setQty] = useState('10');
  const [limit, setLimit] = useState('');
  const [stop, setStop] = useState('');
  const [trailBy, setTrailBy] = useState<'percent' | 'value'>('percent');
  const [trail, setTrail] = useState('2');
  const [limitOffset, setLimitOffset] = useState('0.05');
  const [duration, setDuration] = useState<Duration>('DAY');
  const [session, setSession] = useState<Session>('NORMAL');
  const [tp, setTp] = useState('4');
  const [sl, setSl] = useState('2');
  const [useTrail, setUseTrail] = useState(false);
  const [entryLimit, setEntryLimit] = useState(false);
  const [preview, setPreview] = useState<{ body: TicketBody; description: string; json: unknown; mode: string } | null>(null);
  const [msg, setMsg] = useState<{ tone: 'good' | 'bad'; text: string } | null>(null);

  const buildBody = (): TicketBody => {
    const quantity = Number(qty);
    if (mode === 'bracket') {
      return { bracket: {
        symbol, quantity, side: side === 'SELL_SHORT' ? 'SELL_SHORT' : 'BUY',
        entryType: entryLimit ? 'LIMIT' : 'MARKET', entryLimitPrice: entryLimit ? num(limit) : undefined,
        takeProfitPercent: num(tp), ...(useTrail ? { trailingStopPercent: num(sl) } : { stopLossPercent: num(sl) }),
      } };
    }
    const needsTrail = type === 'TRAILING_STOP' || type === 'TRAILING_STOP_LIMIT';
    return { ticket: {
      kind: 'single', symbol, side, quantity, type, duration, session,
      ...(['LIMIT', 'STOP_LIMIT', 'LIMIT_ON_CLOSE'].includes(type) ? { limitPrice: num(limit) } : {}),
      ...(['STOP', 'STOP_LIMIT'].includes(type) ? { stopPrice: num(stop) } : {}),
      ...(needsTrail ? { trail: { by: trailBy, amount: Number(trail), basis: 'LAST' as const } } : {}),
      ...(type === 'TRAILING_STOP_LIMIT' ? { limitOffset: num(limitOffset) } : {}),
    } };
  };

  const doPreview = async () => {
    setMsg(null);
    try {
      const body = buildBody();
      const r = await a.previewOrder.mutateAsync(body);
      setPreview({ body, description: r.description, json: r.schwabOrder, mode: r.mode });
    } catch (e) { setMsg({ tone: 'bad', text: (e as Error).message }); }
  };
  const doSend = async () => {
    if (!preview) return;
    try {
      const r = await a.placeOrder.mutateAsync(preview.body);
      setMsg({ tone: 'good', text: `${r.order.isPaper ? 'Paper' : 'Live'} order placed: ${r.order.description}` });
      setPreview(null);
    } catch (e) { setMsg({ tone: 'bad', text: (e as Error).message }); }
  };

  const showLimit = mode === 'bracket' ? entryLimit : ['LIMIT', 'STOP_LIMIT', 'LIMIT_ON_CLOSE'].includes(type);
  const showStop = mode === 'single' && ['STOP', 'STOP_LIMIT'].includes(type);
  const showTrail = mode === 'single' && (type === 'TRAILING_STOP' || type === 'TRAILING_STOP_LIMIT');
  const est = quote ? quote.lastPrice * (Number(qty) || 0) : null;
  const buyish = side === 'BUY' || side === 'BUY_TO_COVER';

  return (
    <Panel title="ORDER TICKET" icon={<Send className="h-3 w-3" />} right={<Pill tone={isLive ? 'bad' : 'warn'}>{isLive ? '⚡ LIVE' : 'PAPER'}</Pill>}>
      <div className="space-y-2.5">
        <div className="flex items-baseline justify-between">
          <span className="font-mono text-xl font-bold">{symbol || '—'}</span>
          {quote && <span className="font-mono text-xs text-muted-foreground">bid {px(quote.bidPrice)} · ask {px(quote.askPrice)}</span>}
        </div>

        <div className="grid grid-cols-2 gap-1 rounded bg-white/[0.03] p-0.5">
          {(['bracket', 'single'] as const).map(m => (
            <button key={m} onClick={() => setMode(m)} className={cx('rounded py-1 text-[10px] font-bold tracking-wider', mode === m ? 'bg-emerald-500/20 text-emerald-300' : 'text-muted-foreground')}>
              {m === 'bracket' ? 'BRACKET (entry + OCO exits)' : 'SINGLE ORDER'}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-1">
          {(mode === 'bracket' ? (['BUY', 'SELL_SHORT'] as OrderSide[]) : SIDES).map(s => (
            <button key={s} onClick={() => setSide(s)}
              className={cx('rounded border py-1.5 text-[10px] font-bold tracking-wider', side === s
                ? (s === 'BUY' || s === 'BUY_TO_COVER' ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300' : 'border-rose-400/60 bg-rose-500/20 text-rose-300')
                : 'border-white/10 text-muted-foreground')}>
              {s.replace(/_/g, ' ')}
            </button>
          ))}
        </div>

        <label className="block text-[10px] font-bold tracking-wider text-muted-foreground">QUANTITY
          <input className={inputCls} inputMode="numeric" value={qty} onChange={e => setQty(e.target.value.replace(/[^0-9]/g, ''))} />
        </label>

        {mode === 'single' && (
          <label className="block text-[10px] font-bold tracking-wider text-muted-foreground">TYPE
            <select className={inputCls} value={type} onChange={e => setType(e.target.value as OrderType)}>
              {TYPES.map(t => <option key={t} value={t}>{t.replace(/_/g, ' ')}</option>)}
            </select>
          </label>
        )}
        {mode === 'bracket' && (
          <label className="flex items-center gap-2 text-[10px] font-bold tracking-wider text-muted-foreground">
            <input type="checkbox" checked={entryLimit} onChange={e => setEntryLimit(e.target.checked)} /> LIMIT ENTRY (otherwise market)
          </label>
        )}

        <div className="grid grid-cols-2 gap-2">
          {showLimit && <label className="block text-[10px] font-bold tracking-wider text-muted-foreground">LIMIT $<input className={inputCls} value={limit} placeholder={quote ? px(quote.lastPrice) : ''} onChange={e => setLimit(e.target.value)} /></label>}
          {showStop && <label className="block text-[10px] font-bold tracking-wider text-muted-foreground">STOP $<input className={inputCls} value={stop} onChange={e => setStop(e.target.value)} /></label>}
          {showTrail && <>
            <label className="block text-[10px] font-bold tracking-wider text-muted-foreground">TRAIL BY
              <select className={inputCls} value={trailBy} onChange={e => setTrailBy(e.target.value as 'percent' | 'value')}><option value="percent">%</option><option value="value">$</option></select>
            </label>
            <label className="block text-[10px] font-bold tracking-wider text-muted-foreground">AMOUNT<input className={inputCls} value={trail} onChange={e => setTrail(e.target.value)} /></label>
          </>}
          {mode === 'single' && type === 'TRAILING_STOP_LIMIT' && <label className="block text-[10px] font-bold tracking-wider text-muted-foreground">LIMIT OFFSET $<input className={inputCls} value={limitOffset} onChange={e => setLimitOffset(e.target.value)} /></label>}
        </div>

        {mode === 'bracket' ? (
          <div className="space-y-2 rounded border border-white/10 p-2">
            <div className="grid grid-cols-2 gap-2">
              <label className="block text-[10px] font-bold tracking-wider text-emerald-300/80">TAKE PROFIT %<input className={inputCls} value={tp} onChange={e => setTp(e.target.value)} /></label>
              <label className="block text-[10px] font-bold tracking-wider text-rose-300/80">{useTrail ? 'TRAILING STOP %' : 'STOP LOSS %'}<input className={inputCls} value={sl} onChange={e => setSl(e.target.value)} /></label>
            </div>
            <label className="flex items-center gap-2 text-[10px] text-muted-foreground"><input type="checkbox" checked={useTrail} onChange={e => setUseTrail(e.target.checked)} /> Use a trailing stop instead of a fixed stop</label>
            {quote && Number(tp) > 0 && Number(sl) > 0 && (
              <div className="flex justify-between font-mono text-[10px]">
                <span className="text-emerald-300">TP ≈ {px(quote.lastPrice * (1 + (buyish ? 1 : -1) * Number(tp) / 100))}</span>
                <span className="text-rose-300">SL ≈ {px(quote.lastPrice * (1 - (buyish ? 1 : -1) * Number(sl) / 100))}</span>
                <span className="text-muted-foreground">R:R {(Number(tp) / Number(sl)).toFixed(2)}</span>
              </div>
            )}
            <p className="text-[10px] text-muted-foreground">Exits are held at Schwab as GTC orders: when one fills, the other is cancelled.</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <label className="block text-[10px] font-bold tracking-wider text-muted-foreground">DURATION
              <select className={inputCls} value={duration} onChange={e => setDuration(e.target.value as Duration)}>{DURATIONS.map(d => <option key={d} value={d}>{d.replace(/_/g, ' ')}</option>)}</select>
            </label>
            <label className="block text-[10px] font-bold tracking-wider text-muted-foreground">SESSION
              <select className={inputCls} value={session} onChange={e => setSession(e.target.value as Session)}>{SESSIONS.map(s => <option key={s} value={s}>{s}</option>)}</select>
            </label>
          </div>
        )}

        {est !== null && <div className="flex justify-between text-[10px] text-muted-foreground"><span>Est. value</span><span className="font-mono">{est.toLocaleString('en-US', { style: 'currency', currency: 'USD' })}</span></div>}

        <button className={cx(btnGo, 'h-9 w-full text-xs')} disabled={!symbol || !canTrade || killSwitch || a.previewOrder.isPending || !(Number(qty) > 0)} onClick={doPreview}>
          <ShieldCheck className="h-3.5 w-3.5" /> REVIEW ORDER
        </button>
        {!canTrade && <p className="text-[10px] text-amber-300">This bot needs paper or live trading permission to place orders.</p>}
        {killSwitch && <p className="text-[10px] text-rose-300">Kill switch is on. Turn it off to place orders.</p>}
        {msg && <p className={cx('text-[11px]', msg.tone === 'good' ? 'text-emerald-300' : 'text-rose-300')}>{msg.text}</p>}
      </div>

      <AnimatePresence>
        {preview && (
          <motion.div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <motion.div className="w-full max-w-md space-y-3 rounded-lg border border-white/15 bg-slate-950 p-4 shadow-2xl" initial={{ scale: 0.95 }} animate={{ scale: 1 }} exit={{ scale: 0.95 }}>
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-bold tracking-[0.2em] text-emerald-300">CONFIRM ORDER</h4>
                <button onClick={() => setPreview(null)} className="text-muted-foreground hover:text-foreground"><X className="h-4 w-4" /></button>
              </div>
              <Pill tone={preview.mode === 'live' ? 'bad' : 'warn'}>{preview.mode === 'live' ? '⚡ LIVE — REAL MONEY' : 'PAPER — SIMULATED'}</Pill>
              <p className="font-mono text-sm">{preview.description}</p>
              <details className="text-[10px] text-muted-foreground"><summary className="cursor-pointer">Exact order sent to Schwab</summary>
                <pre className="mt-1 max-h-48 overflow-auto rounded bg-black/60 p-2">{JSON.stringify(preview.json, null, 2)}</pre>
              </details>
              <div className="flex gap-2">
                <button className={cx(btnGhost, 'h-9 flex-1')} onClick={() => setPreview(null)}>CANCEL</button>
                <button className={cx(preview.mode === 'live' ? btnBad : btnGo, 'h-9 flex-1')} disabled={a.placeOrder.isPending} onClick={doSend}>
                  {a.placeOrder.isPending ? 'SENDING…' : preview.mode === 'live' ? 'SEND LIVE ORDER' : 'SEND PAPER ORDER'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </Panel>
  );
}
