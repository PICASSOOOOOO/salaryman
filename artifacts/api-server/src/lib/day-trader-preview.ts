// Dry run of the Day Trader pipeline for the workspace: what each stage says
// right now for each symbol, without placing anything. Pure module.

import type { SchwabCandle } from "./schwab-api";
import {
  checkEntry, planExit, sizeTrade, riskGate, sessionInfo, entryWindowOpen, sessionBars, nyTime, fmtMin,
  type DayTraderConfig, type SessionInfo, type OpeningRange,
} from "./day-trader";

export type StageState = "pass" | "wait" | "block" | "idle";

export interface SymbolPreview {
  symbol: string;
  lastPrice: number | null;
  entered: boolean;
  stages: {
    setup: { state: StageState; note: string };
    entry: { state: StageState; note: string; level?: number; distancePct?: number; triggerAt?: string; triggerPrice?: number; or?: OpeningRange };
    plan: { state: StageState; note: string; stop?: number; target?: number; riskPerShare?: number; rewardRisk?: number; stopRule?: string };
    size: { state: StageState; note: string; shares?: number; decidedBy?: string; limits?: Record<string, number>; orderUsd?: number; maxLossUsd?: number };
    risk: { state: StageState; note: string; blocks?: string[]; warnings?: string[] };
  };
}

export interface DayTraderPreview {
  session: SessionInfo & { nowMin: number; nowLabel: string; date: string; window: { ok: boolean; reason?: string } };
  budgetUsd: number | null;
  usage: { trades: number; maxTrades: number; lossUsed: number; maxDailyLoss: number };
  symbols: SymbolPreview[];
}

export function previewDayTrader(args: {
  cfg: DayTraderConfig;
  now: Date;
  candles: Record<string, SchwabCandle[] | undefined>;
  quotes: Record<string, number | undefined>;
  setupHits?: Record<string, string[] | undefined>;
  budgetUsd: number | null;
  cashUsd?: number;
  todayEntries: Array<{ symbol: string; maxLossUsd: number }>;
}): DayTraderPreview {
  const { cfg, now } = args;
  const session = sessionInfo(now, cfg);
  const window = entryWindowOpen(now, session);
  const t = nyTime(now);
  const entered = new Set(args.todayEntries.map(e => e.symbol));

  const symbols = cfg.watchlist.map((symbol): SymbolPreview => {
    const last = args.quotes[symbol] ?? null;
    const idle = (note: string) => ({ state: "idle" as StageState, note });
    const p: SymbolPreview = {
      symbol, lastPrice: last, entered: entered.has(symbol),
      stages: { setup: idle("—"), entry: idle("—"), plan: idle("—"), size: idle("—"), risk: idle("—") },
    };

    // 1. Daily setup filter
    if (cfg.requireDailySetup.length === 0) p.stages.setup = { state: "pass", note: "no daily filter" };
    else {
      const hits = args.setupHits?.[symbol];
      if (!hits) p.stages.setup = { state: "wait", note: "daily data not loaded" };
      else {
        const match = hits.filter(h => cfg.requireDailySetup.includes(h as never));
        p.stages.setup = match.length ? { state: "pass", note: match.join(", ") } : { state: "block", note: hits.length ? `has ${hits.join(", ")}` : "no daily setup" };
      }
    }
    if (p.entered) { p.stages.entry = { state: "pass", note: "already entered today" }; return p; }
    if (p.stages.setup.state === "block") return p;

    // 2. Entry
    const candles = args.candles[symbol];
    if (!candles || candles.length === 0) { p.stages.entry = { state: "wait", note: "no intraday bars (connect Schwab)" }; return p; }
    const e = checkEntry(candles, now, cfg, cfg.setup === "level" ? cfg.levels[symbol] : undefined);
    if (e.status === "waiting") {
      const ref = last ?? e.lastClose;
      p.stages.entry = { state: "wait", note: e.reason, level: e.level, or: e.or, distancePct: ((e.level - ref) / e.level) * 100 };
      return p;
    }
    if (e.status !== "triggered") { p.stages.entry = { state: e.status === "expired" ? "block" : "wait", note: e.reason, or: e.or }; return p; }
    const stale = t.minutes - e.barClose > 2 * cfg.barMinutes;
    p.stages.entry = {
      state: stale ? "block" : "pass", level: e.level, or: e.or, triggerAt: fmtMin(e.barClose), triggerPrice: e.price,
      note: stale ? `triggered ${fmtMin(e.barClose)} ET — too old to chase` : `closed $${e.price.toFixed(2)} above $${e.level.toFixed(2)} at ${fmtMin(e.barClose)} ET`,
    };
    if (stale) return p;

    // 3. Plan
    const bars = sessionBars(candles, now, cfg.barMinutes).filter(b => b.startMin < e.barClose);
    const plan = planExit({ entry: e.price, or: e.or, stop: cfg.stop, targetR: cfg.targetR, flatBy: session.flatBy, barsForAtr: bars });
    if (!plan.ok) { p.stages.plan = { state: "block", note: plan.error }; return p; }
    p.stages.plan = {
      state: "pass", note: `stop $${plan.plan.stop.toFixed(2)} · target $${plan.plan.target.toFixed(2)}`,
      stop: plan.plan.stop, target: plan.plan.target, riskPerShare: plan.plan.riskPerShare, rewardRisk: plan.plan.rewardRisk, stopRule: plan.plan.stopRule,
    };

    // 4. Size
    if (!args.budgetUsd) { p.stages.size = { state: "block", note: "set a budget" }; return p; }
    const sizingPlan = last && last > plan.plan.entry
      ? { ...plan.plan, entry: last, riskPerShare: Math.round((last - plan.plan.stop) * 100) / 100 }
      : plan.plan;
    const size = sizeTrade(sizingPlan, cfg, args.budgetUsd, args.cashUsd);
    p.stages.size = {
      state: size.ok ? "pass" : "block", note: size.ok ? `${size.shares} shares · ${size.decidedBy}` : size.error!,
      shares: size.shares, decidedBy: size.decidedBy, limits: size.limits, orderUsd: size.orderUsd, maxLossUsd: size.maxLossUsd,
    };
    if (!size.ok) return p;

    // 5. Risk gate
    const v = riskGate(symbol, plan.plan, size.shares, cfg, {
      now, session, budgetUsd: args.budgetUsd, cashUsd: args.cashUsd, todayEntries: args.todayEntries,
      todayOrders: args.todayEntries.length, freshPrice: last ?? undefined,
    });
    p.stages.risk = { state: v.verdict === "PASS" ? "pass" : "block", note: v.verdict === "PASS" ? "PASS" : v.blocks[0], blocks: v.blocks, warnings: v.warnings };
    return p;
  });

  return {
    session: { ...session, nowMin: t.minutes, nowLabel: fmtMin(t.minutes), date: t.date, window },
    budgetUsd: args.budgetUsd,
    usage: {
      trades: args.todayEntries.length, maxTrades: cfg.maxTradesPerDay,
      lossUsed: Math.round(args.todayEntries.reduce((s, e) => s + e.maxLossUsd, 0) * 100) / 100, maxDailyLoss: cfg.maxDailyLossUsd,
    },
    symbols,
  };
}
