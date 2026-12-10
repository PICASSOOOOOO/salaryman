// THE FIELD — salaryman's trading workspace.
// Watchlist · chart · order ticket on top; a dock with the Day Trader, positions,
// orders, conditional orders, alerts, Custom Rules, performance and activity.
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import {
  Activity, Bell, Crosshair, Gauge as GaugeIcon, LineChart, ListOrdered, Maximize2, Minimize2, Octagon, Radar, Wallet, Wand2, Workflow,
} from 'lucide-react';
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable';
import { useDayTrader, useFieldActions, useQuotes, useSummary, usd, tone } from './api';
import { nyNow } from './indicators';
import { FieldChart } from './FieldChart';
import { OrderTicket } from './OrderTicket';
import { DayTraderPanel } from './DayTraderPanel';
import { AlertsPanel, ConditionalPanel, CustomRulesPanel } from './AutomationPanels';
import { ActivityFeed, OrdersPanel, PerformancePanel, PositionsPanel, Watchlist } from './DockPanels';
import { Empty, Panel, Pill, Stat, btnBad, btnGhost, cx } from './ui';

type DockTab = 'daytrader' | 'positions' | 'orders' | 'conditional' | 'alerts' | 'rules' | 'performance' | 'activity';
const DEFAULT_WATCHLIST = ['SPY', 'QQQ', 'AAPL', 'NVDA', 'TSLA', 'MSFT', 'AMZN', 'META'];

function useStoredList(key: string, fallback: string[]) {
  const [list, setList] = useState<string[]>(() => {
    try { const v = JSON.parse(localStorage.getItem(key) ?? 'null'); return Array.isArray(v) && v.length ? v : fallback; } catch { return fallback; }
  });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(list)); } catch { /* storage unavailable */ } }, [key, list]);
  return [list, setList] as const;
}

function useIsNarrow() {
  const [narrow, setNarrow] = useState(() => typeof window !== 'undefined' && window.innerWidth < 1024);
  useEffect(() => { const f = () => setNarrow(window.innerWidth < 1024); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f); }, []);
  return narrow;
}

function Clock() {
  const [t, setT] = useState(nyNow());
  useEffect(() => { const i = setInterval(() => setT(nyNow()), 1000); return () => clearInterval(i); }, []);
  return <span className="font-mono text-[11px] tabular-nums text-muted-foreground">{t.label}</span>;
}

export default function TheField({ bot }: { bot: { id: number; name?: string; permissions: string[] }; boomer?: boolean }) {
  const botId = bot.id;
  const summary = useSummary(botId);
  const dayTrader = useDayTrader(botId);
  const actions = useFieldActions(botId);
  const narrow = useIsNarrow();
  const [full, setFull] = useState(false);
  const [dock, setDock] = useState<DockTab>('daytrader');
  const [confirmKill, setConfirmKill] = useState(false);

  const dtList = dayTrader.data && dayTrader.data.configured && 'config' in dayTrader.data ? dayTrader.data.config.watchlist : null;
  const [watch, setWatch] = useStoredList(`the-field:watchlist:${botId}`, DEFAULT_WATCHLIST);
  const [symbol, setSymbol] = useState<string>(() => watch[0] ?? 'SPY');
  // Day-trader symbols always show in the watchlist.
  const symbols = useMemo(() => [...new Set([...(dtList ?? []), ...watch])].slice(0, 25), [dtList, watch]);
  const quotes = useQuotes(botId, symbols);

  useEffect(() => {
    if (!full) return;
    const f = (e: KeyboardEvent) => { if (e.key === 'Escape') setFull(false); };
    window.addEventListener('keydown', f);
    return () => window.removeEventListener('keydown', f);
  }, [full]);

  const s = summary.data;
  const canTrade = bot.permissions.some(p => p === 'trading_paper' || p === 'trading_execute');
  const isLive = !!s && s.account.connected && !s.account.isPaperMode;
  const pick = (sym: string) => { setSymbol(sym); };

  const DOCK: Array<{ id: DockTab; label: string; icon: ReactNode; badge?: number }> = [
    { id: 'daytrader', label: 'DAY TRADER', icon: <Crosshair className="h-3 w-3" /> },
    { id: 'positions', label: 'POSITIONS', icon: <Wallet className="h-3 w-3" />, badge: s?.counts.openPositions },
    { id: 'orders', label: 'ORDERS', icon: <ListOrdered className="h-3 w-3" />, badge: s?.counts.workingOrders },
    { id: 'conditional', label: 'CONDITIONAL', icon: <Workflow className="h-3 w-3" />, badge: s?.counts.pendingConditional },
    { id: 'alerts', label: 'ALERTS', icon: <Bell className="h-3 w-3" />, badge: s?.counts.activeAlerts },
    { id: 'rules', label: 'CUSTOM RULES', icon: <Wand2 className="h-3 w-3" /> },
    { id: 'performance', label: 'PERFORMANCE', icon: <LineChart className="h-3 w-3" /> },
    { id: 'activity', label: 'ACTIVITY', icon: <Activity className="h-3 w-3" /> },
  ];

  const header = (
    <div className="flex flex-wrap items-center gap-2 border-b border-emerald-400/20 bg-gradient-to-r from-emerald-500/[0.08] via-transparent to-sky-500/[0.06] px-3 py-2">
      <div className="flex items-center gap-2">
        <motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 12, ease: 'linear' }}><Radar className="h-5 w-5 text-emerald-300" /></motion.div>
        <div className="leading-tight">
          <div className="text-sm font-black tracking-[0.35em] text-emerald-200">THE FIELD</div>
          <div className="text-[9px] tracking-[0.2em] text-muted-foreground">{bot.name ? bot.name.toUpperCase() : 'TRADING WORKSPACE'}</div>
        </div>
      </div>
      <Pill tone={isLive ? 'bad' : 'warn'}>{isLive ? '⚡ LIVE' : '📄 PAPER'}</Pill>
      <Pill tone={s?.marketOpen ? 'good' : 'muted'}>{s?.marketOpen ? '● MARKET OPEN' : '○ MARKET CLOSED'}</Pill>
      <Clock />
      {s && !s.account.connected && <Pill tone="warn">SCHWAB NOT CONNECTED</Pill>}
      <div className="ml-auto flex flex-wrap items-center gap-1.5">
        {s && <>
          <Stat label="TODAY" value={usd(s.pnl.today, true)} valueClass={tone(s.pnl.today)} />
          <Stat label="OPEN P&L" value={usd(s.pnl.unrealized, true)} valueClass={tone(s.pnl.unrealized)} />
          {s.account.connected && s.account.cachedEquity != null && <Stat label="EQUITY" value={usd(s.account.cachedEquity / 100)} />}
        </>}
        {s?.killSwitch
          ? <button className={btnGhost} onClick={() => actions.killSwitch.mutate(false)}><Octagon className="h-3 w-3" />RESUME TRADING</button>
          : <button className={btnBad} onClick={() => setConfirmKill(true)}><Octagon className="h-3 w-3" />KILL SWITCH</button>}
        <button className={btnGhost} title={full ? 'Exit full screen (Esc)' : 'Full screen'} onClick={() => setFull(f => !f)}>{full ? <Minimize2 className="h-3 w-3" /> : <Maximize2 className="h-3 w-3" />}</button>
      </div>
      {s?.killSwitch && <div className="w-full rounded border border-rose-400/40 bg-rose-500/10 px-2 py-1 text-[11px] text-rose-200">Kill switch is ON: no new orders, conditional orders are cancelled. Stops protecting open positions stay at Schwab.</div>}
    </div>
  );

  const dockView = (
    <div className="flex h-full min-h-0 flex-col rounded-md border border-white/10 bg-black/40">
      <div className="flex gap-0.5 overflow-x-auto border-b border-white/10 px-1.5 pt-1.5">
        {DOCK.map(t => (
          <button key={t.id} onClick={() => setDock(t.id)}
            className={cx('flex shrink-0 items-center gap-1 rounded-t px-2.5 py-1.5 text-[10px] font-bold tracking-wider', dock === t.id ? 'bg-emerald-500/15 text-emerald-300' : 'text-muted-foreground hover:text-foreground')}>
            {t.icon}{t.label}{!!t.badge && <span className="rounded bg-white/10 px-1 font-mono text-[9px]">{t.badge}</span>}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-3">
        {dock === 'daytrader' && <DayTraderPanel botId={botId} onPickSymbol={pick} />}
        {dock === 'positions' && (s ? <PositionsPanel positions={s.openPositions} onPick={pick} /> : <Empty>Loading…</Empty>)}
        {dock === 'orders' && <OrdersPanel botId={botId} />}
        {dock === 'conditional' && <ConditionalPanel botId={botId} symbol={symbol} />}
        {dock === 'alerts' && <AlertsPanel botId={botId} symbol={symbol} />}
        {dock === 'rules' && <CustomRulesPanel botId={botId} symbol={symbol} />}
        {dock === 'performance' && (s ? <PerformancePanel s={s} /> : <Empty>Loading…</Empty>)}
        {dock === 'activity' && (s ? <ActivityFeed items={s.activity} /> : <Empty>Loading…</Empty>)}
      </div>
    </div>
  );

  const watchView = (
    <Panel title="WATCHLIST" icon={<GaugeIcon className="h-3 w-3" />}>
      <Watchlist symbols={symbols} quotes={quotes.data?.quotes ?? {}} source={quotes.data?.source} selected={symbol} onSelect={pick}
        onAdd={sym => { if (/^[A-Z0-9.\/^-]{1,12}$/.test(sym)) setWatch(w => [...new Set([...w, sym])]); setSymbol(sym); }}
        onRemove={sym => setWatch(w => w.filter(x => x !== sym))} />
    </Panel>
  );
  const chartView = <FieldChart botId={botId} symbol={symbol} positions={s?.openPositions ?? []} />;
  const ticketView = <OrderTicket botId={botId} symbol={symbol} quote={quotes.data?.quotes[symbol]} isLive={isLive} canTrade={canTrade} killSwitch={!!s?.killSwitch} />;

  const body = narrow ? (
    <div className="space-y-3 p-2">
      <div className="h-56">{watchView}</div>
      <div className="h-[380px]">{chartView}</div>
      {ticketView}
      <div className="h-[560px]">{dockView}</div>
    </div>
  ) : (
    <ResizablePanelGroup direction="vertical" autoSaveId={`the-field:v:${botId}`} className="p-2">
      <ResizablePanel defaultSize={58} minSize={30}>
        <ResizablePanelGroup direction="horizontal" autoSaveId={`the-field:h:${botId}`}>
          <ResizablePanel defaultSize={17} minSize={12}>{watchView}</ResizablePanel>
          <ResizableHandle className="mx-1 bg-transparent" withHandle />
          <ResizablePanel defaultSize={58} minSize={30}>{chartView}</ResizablePanel>
          <ResizableHandle className="mx-1 bg-transparent" withHandle />
          <ResizablePanel defaultSize={25} minSize={18}>{ticketView}</ResizablePanel>
        </ResizablePanelGroup>
      </ResizablePanel>
      <ResizableHandle className="my-1 bg-transparent" withHandle />
      <ResizablePanel defaultSize={42} minSize={20}>{dockView}</ResizablePanel>
    </ResizablePanelGroup>
  );

  return (
    <div className={cx(
      'flex flex-col overflow-hidden bg-slate-950 text-foreground [background-image:radial-gradient(circle_at_20%_0%,rgba(16,185,129,0.08),transparent_40%),radial-gradient(circle_at_100%_100%,rgba(56,189,248,0.06),transparent_40%)]',
      full ? 'fixed inset-0 z-[70]' : 'rounded-lg border border-emerald-400/20',
      !full && !narrow && 'h-[calc(100vh-180px)] min-h-[720px]',
    )}>
      {header}
      <div className="min-h-0 flex-1">{summary.isError ? <Empty>{(summary.error as Error).message}</Empty> : body}</div>

      {confirmKill && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-sm space-y-3 rounded-lg border border-rose-400/40 bg-slate-950 p-4">
            <div className="text-xs font-bold tracking-[0.2em] text-rose-300">ACTIVATE KILL SWITCH?</div>
            <p className="text-xs text-muted-foreground">This cancels working orders at Schwab, cancels pending conditional and paper orders, and stops every strategy from opening new trades. Stops already protecting open positions stay in place.</p>
            <div className="flex gap-2">
              <button className={cx(btnGhost, 'h-9 flex-1')} onClick={() => setConfirmKill(false)}>KEEP TRADING</button>
              <button className={cx(btnBad, 'h-9 flex-1')} disabled={actions.killSwitch.isPending} onClick={async () => { await actions.killSwitch.mutateAsync(true).catch(() => {}); setConfirmKill(false); }}>STOP EVERYTHING</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
