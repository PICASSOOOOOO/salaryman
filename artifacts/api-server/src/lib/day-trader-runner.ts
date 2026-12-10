// Runs the Day Trader pipeline for one strategy on each trading scan:
// daily-setup filter → opening-range trigger → exit plan → sizing → risk gate →
// bracket order (Schwab-side stop + target in live mode) → trade log.
// Exits (stop, target, flat-by) are handled in checkOpenPositions.

import { and, eq, gte } from "drizzle-orm";
import { db, botTradeLogTable, type BotTradingAccount } from "@workspace/db";
import type { IncomingMessage } from "./bot-connectors";
import { getPriceHistory, getQuotes, type SchwabCandle, type SchwabCredentials } from "./schwab-api";
import {
  DAY_TRADER_STRATEGY_TYPE, parseDayTraderConfig, sessionInfo, entryWindowOpen, checkEntry, planExit, sizeTrade,
  riskGate, dailySetups, sessionBars, nyTime, fmtMin, type DayTraderConfig, type DailySetup,
} from "./day-trader";
import { placeProtectedEntry } from "./order-automation";

type OnMessage = (msg: IncomingMessage) => Promise<void>;
type Strategy = { strategyType: string; parameters: unknown; killSwitch?: boolean };

const say = (onMessage: OnMessage, text: string) => onMessage({ platform: "thinkorswim", externalUserId: "system", text }).catch(() => {});

// One message per (bot, day, symbol, reason) so a BLOCK isn't repeated every scan.
const lastNote = new Map<string, string>();
function noteOnce(key: string, reason: string): boolean {
  if (lastNote.get(key) === reason) return false;
  lastNote.set(key, reason);
  if (lastNote.size > 5000) lastNote.clear();
  return true;
}

const dailySetupCache = new Map<string, DailySetup[]>();

async function setupsFor(botId: number, creds: SchwabCredentials, symbol: string, today: string): Promise<DailySetup[]> {
  const key = `${botId}:${today}:${symbol}`;
  const hit = dailySetupCache.get(key);
  if (hit) return hit;
  const daily = await getPriceHistory(botId, creds.appKey, creds.appSecret, symbol, "month", 2, "daily", 1);
  // Completed sessions only — today's partial bar isn't a daily close yet.
  const closes = daily.filter(c => nyTime(new Date(c.datetime)).date !== today).map(c => c.close);
  const found = dailySetups(closes);
  if (dailySetupCache.size > 5000) dailySetupCache.clear();
  dailySetupCache.set(key, found);
  return found;
}

/** Today's day-trader entries for a bot (New York date). */
async function todaysEntries(botId: number, now: Date) {
  const today = nyTime(now).date;
  const rows = await db.select().from(botTradeLogTable).where(and(
    eq(botTradeLogTable.botId, botId),
    eq(botTradeLogTable.strategyType, DAY_TRADER_STRATEGY_TYPE),
    gte(botTradeLogTable.createdAt, new Date(now.getTime() - 26 * 3600_000)),
  ));
  return rows
    .filter(r => nyTime(r.createdAt).date === today)
    .map(r => ({ symbol: r.symbol, maxLossUsd: Number((r.signal as Record<string, unknown>)?.maxLossUsd ?? 0) }));
}

export async function runDayTrader(
  botId: number, creds: SchwabCredentials, account: BotTradingAccount, strategy: Strategy, onMessage: OnMessage, now = new Date(),
): Promise<void> {
  const parsed = parseDayTraderConfig(strategy.parameters);
  if (!parsed.ok) {
    if (noteOnce(`${botId}:config`, parsed.error)) await say(onMessage, `[DAY_TRADER] Settings need fixing: ${parsed.error}`);
    return;
  }
  const cfg: DayTraderConfig = parsed.config;
  const session = sessionInfo(now, cfg);
  const window = entryWindowOpen(now, session);
  if (!window.ok) return; // nothing to enter now (exits still run in checkOpenPositions)

  const today = nyTime(now).date;
  const nowMin = nyTime(now).minutes;
  const cashUsd = account.cachedBalance !== null && account.cachedBalance !== undefined ? account.cachedBalance / 100 : undefined;
  const budgetUsd = cfg.budget ?? cashUsd;
  if (!budgetUsd) {
    if (noteOnce(`${botId}:budget`, "none")) await say(onMessage, "[DAY_TRADER] Set a budget in the strategy settings (or sync the Schwab balance) before it can size trades.");
    return;
  }

  const entries = await todaysEntries(botId, now);
  const entered = new Set(entries.map(e => e.symbol));
  const candidates = cfg.watchlist.filter(s => !entered.has(s));
  if (candidates.length === 0 || entries.length >= cfg.maxTradesPerDay) return;

  const quotes = await getQuotes(botId, creds.appKey, creds.appSecret, candidates).catch(() => ({} as Record<string, { lastPrice: number }>));

  for (const symbol of candidates) {
    const key = `${botId}:${today}:${symbol}`;
    try {
      if (cfg.requireDailySetup.length > 0) {
        const found = await setupsFor(botId, creds, symbol, today);
        if (!found.some(s => cfg.requireDailySetup.includes(s))) continue;
      }

      const candles: SchwabCandle[] = await getPriceHistory(botId, creds.appKey, creds.appSecret, symbol, "day", 1, "minute", 5);
      const entry = checkEntry(candles, now, cfg, cfg.setup === "level" ? cfg.levels[symbol] : undefined);
      if (entry.status !== "triggered") continue;

      // A trigger more than ~2 bars old is a different (late) trade — don't chase it.
      if (nowMin - entry.barClose > 2 * cfg.barMinutes) {
        if (noteOnce(key, "late")) await say(onMessage, `[DAY_TRADER] ${symbol} triggered at ${fmtMin(entry.barClose)} ET, too long ago to enter now. Skipped.`);
        continue;
      }

      const fresh = quotes[symbol]?.lastPrice;
      const bars = sessionBars(candles, now, cfg.barMinutes).filter(b => b.startMin < entry.barClose);
      const planned = planExit({ entry: entry.price, or: entry.or, stop: cfg.stop, targetR: cfg.targetR, flatBy: session.flatBy, barsForAtr: bars });
      if (!planned.ok) {
        if (noteOnce(key, planned.error)) await say(onMessage, `[DAY_TRADER] ${symbol} triggered but no valid exit plan: ${planned.error}`);
        continue;
      }
      // Size from the higher of the trigger price and a fresh quote (a run-up means more risk per share).
      const sizingPlan = fresh && fresh > planned.plan.entry
        ? { ...planned.plan, entry: fresh, riskPerShare: Math.round((fresh - planned.plan.stop) * 100) / 100,
            rewardRisk: Math.round(((planned.plan.target - fresh) / (fresh - planned.plan.stop)) * 100) / 100 }
        : planned.plan;
      if (sizingPlan.riskPerShare <= 0) continue;
      const size = sizeTrade(sizingPlan, cfg, budgetUsd, cashUsd);
      if (!size.ok) {
        if (noteOnce(key, size.error!)) await say(onMessage, `[DAY_TRADER] ${symbol} not sized: ${size.error}`);
        continue;
      }

      const verdict = riskGate(symbol, planned.plan, size.shares, cfg, {
        now, session, budgetUsd, cashUsd, todayEntries: entries, todayOrders: entries.length, freshPrice: fresh,
      });
      if (verdict.verdict === "BLOCK") {
        const reason = verdict.blocks.join("; ");
        if (noteOnce(key, reason)) await say(onMessage, `[RISK_BLOCK] ${symbol} ${size.shares} shares — ${reason}`);
        continue;
      }

      const plan = planned.plan;
      let orderId = "";
      let brokerProtected = false;
      if (!account.isPaperMode && account.schwabAccountHash) {
        orderId = await placeProtectedEntry({
          botId, creds, accountHash: account.schwabAccountHash, symbol, quantity: size.shares,
          referencePrice: verdict.measuredEntry, stopLossPercent: 0, trailingStopPercent: 0, takeProfitPercent: 0,
          stopPrice: plan.stop, targetPrice: plan.target,
        });
        brokerProtected = true;
      } else {
        orderId = `PAPER-DT-${Date.now()}`;
      }

      const fillPrice = fresh ?? plan.entry;
      await db.insert(botTradeLogTable).values({
        botId, strategyType: DAY_TRADER_STRATEGY_TYPE, symbol, side: "BUY", quantity: size.shares,
        entryPrice: Math.round(fillPrice * 100), isPaper: account.isPaperMode, status: "open", orderId: orderId || null,
        assetType: "EQUITY",
        signal: {
          setup: cfg.setup, level: entry.level, orHigh: entry.or?.high ?? null, orLow: entry.or?.low ?? null,
          triggerAt: fmtMin(entry.barClose), triggerPrice: entry.price, volumeX: entry.volumeX ?? null,
          stopPrice: plan.stop, stopRule: plan.stopRule, targetPrice: plan.target, rewardRisk: plan.rewardRisk,
          riskPerShare: plan.riskPerShare, flatByMin: plan.flatBy, maxLossUsd: verdict.maxLossUsd,
          sizedBy: size.decidedBy, limits: size.limits, warnings: verdict.warnings,
          ...(brokerProtected ? { _brokerProtection: true } : {}),
        },
      });
      entries.push({ symbol, maxLossUsd: verdict.maxLossUsd });

      const mode = account.isPaperMode ? "[PAPER]" : "[LIVE]";
      await say(onMessage,
        `[TRADE_EXECUTED] ${mode} [DAY_TRADER] BUY ${size.shares}x ${symbol} @ ~$${fillPrice.toFixed(2)} | ` +
        `ORB trigger ${fmtMin(entry.barClose)} ET close $${entry.price.toFixed(2)} > $${entry.level.toFixed(2)} | ` +
        `Stop $${plan.stop.toFixed(2)} (${plan.stopRule}) | Target $${plan.target.toFixed(2)} (${cfg.targetR}R) | ` +
        `Max loss $${verdict.maxLossUsd.toFixed(2)} | Sized by ${size.decidedBy} | Flat by ${fmtMin(plan.flatBy)} ET` +
        (verdict.warnings.length ? ` | Note: ${verdict.warnings.join("; ")}` : ""));
      if (entries.length >= cfg.maxTradesPerDay) break;
    } catch (err) {
      console.error(`[DayTrader Bot ${botId}] ${symbol} failed:`, err);
    }
  }
}

/** Exit levels for an open day-trader trade, from the plan saved at entry. */
export function dayTradeExitLevels(signal: Record<string, unknown> | null | undefined): { stop: number; target: number; flatByMin: number } | null {
  if (!signal) return null;
  const stop = Number(signal.stopPrice), target = Number(signal.targetPrice), flatByMin = Number(signal.flatByMin);
  if (!(stop > 0) || !(target > 0) || !Number.isFinite(flatByMin)) return null;
  return { stop, target, flatByMin };
}
