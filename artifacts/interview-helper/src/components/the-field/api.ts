// THE FIELD — data layer: types, fetch helpers and react-query hooks.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '@/lib/api-client';

// ── Types (mirror the api-server responses) ─────────────────────────────────

export type Candle = { datetime: number; open: number; high: number; low: number; close: number; volume: number };
export type Quote = { symbol: string; lastPrice: number; bidPrice: number; askPrice: number; volume: number; openPrice: number; highPrice: number; lowPrice: number; closePrice: number; change: number; percentChange: number };
export type DataSource = 'provider' | 'broker' | 'synthetic' | 'none';

export type Indicator = 'price' | 'sma' | 'ema' | 'rsi' | 'vwap' | 'bb_upper' | 'bb_lower' | 'volume' | 'volume_sma';
export type Operator = '>' | '<' | '>=' | '<=' | 'crosses_above' | 'crosses_below';
export type IndicatorRef = { indicator: Indicator; period?: number };
export type Rule = { left: IndicatorRef; op: Operator; right: IndicatorRef | number };
export type RuleGroup = { match: 'all' | 'any'; rules: Rule[] };

export type OrderType = 'MARKET' | 'LIMIT' | 'STOP' | 'STOP_LIMIT' | 'TRAILING_STOP' | 'TRAILING_STOP_LIMIT' | 'MARKET_ON_CLOSE' | 'LIMIT_ON_CLOSE';
export type OrderSide = 'BUY' | 'SELL' | 'SELL_SHORT' | 'BUY_TO_COVER';
export type Duration = 'DAY' | 'GOOD_TILL_CANCEL' | 'FILL_OR_KILL' | 'IMMEDIATE_OR_CANCEL';
export type Session = 'NORMAL' | 'AM' | 'PM' | 'SEAMLESS';
export type SingleTicket = {
  kind: 'single'; symbol: string; side: OrderSide; quantity: number; type: OrderType;
  limitPrice?: number; stopPrice?: number; trail?: { by: 'value' | 'percent'; amount: number; basis?: 'LAST' | 'BID' | 'ASK' | 'MARK' };
  limitOffset?: number; duration?: Duration; session?: Session;
};
export type OrderTicket = SingleTicket | { kind: 'oco'; orders: OrderTicket[] } | { kind: 'trigger'; first: OrderTicket; then: OrderTicket };
export type BracketBody = { symbol: string; quantity: number; side?: 'BUY' | 'SELL_SHORT'; entryType?: 'MARKET' | 'LIMIT'; entryLimitPrice?: number; takeProfitPercent?: number; stopLossPercent?: number; trailingStopPercent?: number };
export type TicketBody = { ticket: OrderTicket } | { bracket: BracketBody };

export type BotOrder = { id: number; source: string; symbol: string; description: string; isPaper: boolean; status: string; brokerOrderId: string | null; fills: Array<{ side: string; quantity: number; symbol: string; price: number | null; at: string }>; error: string | null; createdAt: string; closedAt: string | null };
export type ConditionalOrder = { id: number; symbol: string; condition: RuleGroup; ticket: OrderTicket; status: string; expiresAt: string | null; triggeredAt: string | null; lastCheckedAt: string | null; lastResult: string | null; createdAt: string };
export type TradeAlert = { id: number; symbol: string; condition: RuleGroup; message: string; repeat: 'once' | 'always'; cooldownMinutes: number; status: string; lastTriggeredAt: string | null; triggerCount: number };

export type OpenPosition = { id: number; symbol: string; side: string; quantity: number; strategyType: string; assetType: string; entryPrice: number; lastPrice: number | null; isPaper: boolean; openedAt: string; unrealizedPnl: number | null; stopPrice: number | null; targetPrice: number | null; brokerProtected: boolean };
export type FieldSummary = {
  account: { connected: false } | { connected: true; isPaperMode: boolean; cachedBalance: number | null; cachedEquity: number | null; dailyPnl: number; lastSyncAt: string | null };
  marketOpen: boolean;
  killSwitch: boolean;
  strategies: Array<{ id: number; strategyType: string; enabled: boolean; killSwitch: boolean }>;
  counts: { workingOrders: number; pendingConditional: number; activeAlerts: number; openPositions: number };
  pnl: { today: number; unrealized: number; total: number; winRate: number | null; avgWin: number | null; avgLoss: number | null; closedTrades: number; byStrategy: Record<string, { trades: number; pnl: number; wins: number }> };
  openPositions: OpenPosition[];
  equityCurve: Array<{ at: string; pnl: number; cumulative: number; symbol: string }>;
  activity: Array<{ at: string; kind: string; text: string; tone: 'good' | 'bad' | 'info' | 'warn' }>;
};

export type StageState = 'pass' | 'wait' | 'block' | 'idle';
export type SymbolPreview = {
  symbol: string; lastPrice: number | null; entered: boolean;
  stages: {
    setup: { state: StageState; note: string };
    entry: { state: StageState; note: string; level?: number; distancePct?: number; triggerAt?: string; triggerPrice?: number; or?: { high: number; low: number } };
    plan: { state: StageState; note: string; stop?: number; target?: number; riskPerShare?: number; rewardRisk?: number; stopRule?: string };
    size: { state: StageState; note: string; shares?: number; decidedBy?: string; limits?: Record<string, number>; orderUsd?: number; maxLossUsd?: number };
    risk: { state: StageState; note: string; blocks?: string[]; warnings?: string[] };
  };
};
export type DayTraderConfig = {
  watchlist: string[]; setup: 'orb' | 'level'; levels: Record<string, number>; orMinutes: number; minVolumeX: number;
  stop: string; targetR: number; budget?: number; cashBufferPct: number; maxPositionPct: number; maxOrderUsd: number; minOrderUsd: number;
  maxLossPerTradeUsd: number; maxDailyLossUsd: number; maxTradesPerDay: number; maxOrdersPerDay: number; minRewardRisk: number;
  noEntriesBefore: string | null; noEntriesAfter: string | null; flatBy: string; blocked: string[]; requireDailySetup: string[];
};
export type DayTraderState =
  | { configured: false; defaults: Omit<DayTraderConfig, 'watchlist'> }
  | { configured: true; strategy: { id: number; enabled: boolean; killSwitch: boolean }; error: string }
  | {
      configured: true; schwabConnected: boolean; strategy: { id: number; enabled: boolean; killSwitch: boolean };
      config: DayTraderConfig; checkedAt: string;
      preview: {
        session: { open: boolean; reason?: string; closeMin: number; earlyClose: boolean; entriesFrom: number | null; entriesUntil: number | null; flatBy: number; nowMin: number; nowLabel: string; date: string; window: { ok: boolean; reason?: string } };
        budgetUsd: number | null; usage: { trades: number; maxTrades: number; lossUsed: number; maxDailyLoss: number }; symbols: SymbolPreview[];
      };
    };

export type Strategy = { id: number; strategyType: string; enabled: boolean; parameters: Record<string, unknown>; maxPositionSize: number; stopLossPercent: number; trailingStopPercent: number; killSwitch: boolean };

// ── Fetch ───────────────────────────────────────────────────────────────────

export class FieldError extends Error {}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await apiFetch(path, init?.body ? { ...init, headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) } } : init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new FieldError((data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data as T;
}
const post = <T,>(path: string, body: unknown) => call<T>(path, { method: 'POST', body: JSON.stringify(body) });

const base = (botId: number) => `/api/bots/${botId}/trading`;

// ── Hooks ───────────────────────────────────────────────────────────────────

const keys = {
  summary: (b: number) => ['field', b, 'summary'] as const,
  quotes: (b: number, s: string) => ['field', b, 'quotes', s] as const,
  candles: (b: number, s: string, r: string) => ['field', b, 'candles', s, r] as const,
  dayTrader: (b: number) => ['field', b, 'day-trader'] as const,
  orders: (b: number) => ['field', b, 'orders'] as const,
  conditional: (b: number) => ['field', b, 'conditional'] as const,
  alerts: (b: number) => ['field', b, 'alerts'] as const,
  strategies: (b: number) => ['field', b, 'strategies'] as const,
};

export function useSummary(botId: number) {
  return useQuery({ queryKey: keys.summary(botId), queryFn: () => call<FieldSummary>(`${base(botId)}/workspace/summary`), refetchInterval: 20_000 });
}
export function useQuotes(botId: number, symbols: string[]) {
  const s = symbols.join(',');
  return useQuery({
    queryKey: keys.quotes(botId, s), enabled: symbols.length > 0, refetchInterval: 15_000,
    queryFn: () => call<{ quotes: Record<string, Quote>; source: DataSource }>(`${base(botId)}/workspace/quotes?symbols=${encodeURIComponent(s)}`),
  });
}
export function useCandles(botId: number, symbol: string, range: 'intraday' | 'daily') {
  return useQuery({
    queryKey: keys.candles(botId, symbol, range), enabled: !!symbol, refetchInterval: range === 'intraday' ? 60_000 : false,
    queryFn: () => call<{ symbol: string; source: DataSource; candles: Candle[]; openingRange: { high: number; low: number } | null; setups: string[] }>(`${base(botId)}/workspace/candles?symbol=${encodeURIComponent(symbol)}&range=${range}`),
  });
}
export function useDayTrader(botId: number) {
  return useQuery({ queryKey: keys.dayTrader(botId), queryFn: () => call<DayTraderState>(`${base(botId)}/workspace/day-trader`), refetchInterval: 30_000 });
}
export function useOrders(botId: number) {
  return useQuery({ queryKey: keys.orders(botId), queryFn: () => call<{ orders: BotOrder[] }>(`${base(botId)}/orders`), refetchInterval: 15_000 });
}
export function useConditional(botId: number) {
  return useQuery({ queryKey: keys.conditional(botId), queryFn: () => call<{ conditionalOrders: ConditionalOrder[] }>(`${base(botId)}/conditional-orders`), refetchInterval: 20_000 });
}
export function useAlerts(botId: number) {
  return useQuery({ queryKey: keys.alerts(botId), queryFn: () => call<{ alerts: TradeAlert[] }>(`${base(botId)}/alerts`), refetchInterval: 30_000 });
}
export function useStrategies(botId: number) {
  return useQuery({ queryKey: keys.strategies(botId), queryFn: () => call<{ strategies: Strategy[] }>(`${base(botId)}/strategies`) });
}

/** All mutations; each refreshes what it affects. */
export function useFieldActions(botId: number) {
  const qc = useQueryClient();
  const refresh = (...k: Array<readonly unknown[]>) => () => { k.forEach(key => qc.invalidateQueries({ queryKey: key })); qc.invalidateQueries({ queryKey: keys.summary(botId) }); };
  return {
    previewOrder: useMutation({ mutationFn: (body: TicketBody) => post<{ ticket: OrderTicket; description: string; schwabOrder: unknown; mode: string }>(`${base(botId)}/orders/preview`, body) }),
    placeOrder: useMutation({ mutationFn: (body: TicketBody) => post<{ order: BotOrder }>(`${base(botId)}/orders`, body), onSuccess: refresh(keys.orders(botId)) }),
    cancelOrder: useMutation({ mutationFn: (id: number) => post<{ order: BotOrder }>(`${base(botId)}/orders/${id}/cancel`, {}), onSuccess: refresh(keys.orders(botId)) }),
    addConditional: useMutation({ mutationFn: (body: { symbol: string; condition: RuleGroup; expiresAt?: string } & TicketBody) => post(`${base(botId)}/conditional-orders`, body), onSuccess: refresh(keys.conditional(botId)) }),
    cancelConditional: useMutation({ mutationFn: (id: number) => post(`${base(botId)}/conditional-orders/${id}/cancel`, {}), onSuccess: refresh(keys.conditional(botId)) }),
    addAlert: useMutation({ mutationFn: (body: { symbol: string; condition: RuleGroup; message?: string; repeat?: 'once' | 'always'; cooldownMinutes?: number }) => post(`${base(botId)}/alerts`, body), onSuccess: refresh(keys.alerts(botId)) }),
    setAlert: useMutation({ mutationFn: ({ id, status }: { id: number; status: 'ACTIVE' | 'DISABLED' }) => call(`${base(botId)}/alerts/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) }), onSuccess: refresh(keys.alerts(botId)) }),
    deleteAlert: useMutation({ mutationFn: (id: number) => call(`${base(botId)}/alerts/${id}`, { method: 'DELETE' }), onSuccess: refresh(keys.alerts(botId)) }),
    evaluate: useMutation({ mutationFn: (body: { symbol: string; condition: RuleGroup }) => post<{ passed: boolean; results: Array<{ passed: boolean; description: string; left: number | null; right: number | null }>; source: DataSource; bars: number }>(`${base(botId)}/workspace/evaluate`, body) }),
    saveStrategy: useMutation({
      mutationFn: (body: { strategyType: string; enabled: boolean; parameters: Record<string, unknown>; maxPositionSize?: number; stopLossPercent?: number; trailingStopPercent?: number }) => post(`${base(botId)}/strategies`, body),
      onSuccess: refresh(keys.strategies(botId), keys.dayTrader(botId)),
    }),
    toggleStrategy: useMutation({
      mutationFn: ({ id, enabled }: { id: number; enabled: boolean }) => call(`${base(botId)}/strategies/${id}`, { method: 'PUT', body: JSON.stringify({ enabled }) }),
      onSuccess: refresh(keys.strategies(botId), keys.dayTrader(botId)),
    }),
    killSwitch: useMutation({ mutationFn: (activate: boolean) => post(`${base(botId)}/kill-switch`, { activate }), onSuccess: refresh(keys.orders(botId), keys.conditional(botId), keys.strategies(botId), keys.dayTrader(botId)) }),
  };
}

// ── Formatting ──────────────────────────────────────────────────────────────

export const usd = (n: number | null | undefined, signed = false) => {
  if (n === null || n === undefined || !Number.isFinite(n)) return '—';
  const s = Math.abs(n).toLocaleString('en-US', { style: 'currency', currency: 'USD' });
  return signed ? `${n >= 0 ? '+' : '−'}${s}` : (n < 0 ? `−${s}` : s);
};
export const px = (n: number | null | undefined) => (n === null || n === undefined ? '—' : n >= 1 ? n.toFixed(2) : n.toFixed(4));
export const pct = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`);
export const hhmm = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')}`;
export const tone = (n: number | null | undefined) => (n === null || n === undefined || n === 0 ? 'text-muted-foreground' : n > 0 ? 'text-emerald-400' : 'text-rose-400');
