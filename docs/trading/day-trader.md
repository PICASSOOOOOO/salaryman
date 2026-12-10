# Day Trader strategy (`day_trader`)

An opening-range-breakout day-trading pipeline for Schwab-connected bots, ported from
[day-trader-skill](https://github.com/Jakeschincariol/day-trader-skill) (MIT, see
`THIRD_PARTY_LICENSES.md`) and wired into salaryman's order engine.

Each 5-minute scan, for every symbol on the strategy's watchlist:

1. **Daily setup filter (optional).** `requireDailySetup` keeps only symbols whose daily closes show
   `breakout_20d`, `bull_flag`, `reclaim_ma20`, `oversold` or `oversold_bounce`.
2. **Entry.** The opening range is the high and low of the first `orMinutes` (15) of the session.
   The trigger is the first **completed** 5-minute bar after it that **closes above** the range high
   (or your `levels` price with `setup: "level"`). A wick above doesn't count, and neither does a close
   exactly at the level. `minVolumeX` can also require volume. A trigger more than 2 bars old is skipped
   instead of chased.
3. **Exit plan, before buying.** Stop at `or-mid` (default), `or-low`, `pct:X` or `atr:K`, rounded down
   to the cent. Target is `targetR` × the risk (default 2R). The plan is refused if the stop is under 0.05%
   of the price.
4. **Sizing.** Whole shares: the smallest of max loss / risk per share, the position cap, the max order
   and the cash after the buffer. If the price ran up since the trigger, it sizes from the higher price.
5. **Risk gate, PASS or BLOCK.** It checks blocked list, order size, position %, cash buffer, stop
   required and on the right side, max loss, reward:risk, daily loss (the max losses of today's entries
   plus this one), trades per day, orders per day, duplicate symbol, and the entry window (no entries
   before 9:45 or after 15:30 ET, NYSE holidays, early closes). A BLOCK is final and is reported once as
   `[RISK_BLOCK]`.
6. **Order.** Live: a market buy with a Schwab-side OCO at the **exact plan prices** (GTC stop + GTC
   take-profit limit). Paper: simulated. The plan is saved in the trade log.
7. **Exits.** Stop, target, or **flat by 15:55 ET** (12:55 on early-close days), win or lose. In live
   mode the bot cancels the Schwab exits before its own flat-by sell, exactly like the other strategies.

The kill switch stops new entries.

## Settings (`POST /api/bots/:id/trading/strategies`)

```json
{
  "strategyType": "day_trader",
  "enabled": true,
  "parameters": {
    "watchlist": ["TSLA", "NVDA", "AMD"],
    "budget": 5000,
    "maxLossPerTradeUsd": 50,
    "maxDailyLossUsd": 150,
    "maxTradesPerDay": 3,
    "stop": "or-mid",
    "targetR": 2
  }
}
```

| Setting | Default | |
|---|---|---|
| `watchlist` | (required) | Up to 25 US stock tickers |
| `setup` / `levels` | `orb` / `{}` | `"level"` needs `{ "TSLA": 371.20 }` per symbol and a `pct:`/`atr:` stop |
| `orMinutes`, `minVolumeX` | 15, 0 | Opening range length (multiple of 5); trigger volume multiple |
| `stop`, `targetR` | `or-mid`, 2 | |
| `budget` | Schwab cash balance | Money this bot may use. Only money you can afford to lose |
| `cashBufferPct`, `maxPositionPct` | 10, 75 | |
| `maxOrderUsd`, `minOrderUsd` | 4000, 5 | |
| `maxLossPerTradeUsd`, `maxDailyLossUsd` | 50, 150 | Loss **if the stop fills at the stop**. Gaps can fill past it |
| `maxTradesPerDay`, `maxOrdersPerDay` | 3, 10 | |
| `minRewardRisk` | 1 | |
| `noEntriesBefore`, `noEntriesAfter`, `flatBy` | 09:45, 15:30, 15:55 | New York time; `null` turns an entry limit off |
| `blocked` | [] | Tickers never to trade |
| `requireDailySetup` | [] | Any of the five daily setups |

## Differences from the original skills

- It runs automatically inside salaryman instead of step by step in a Claude chat. The original asks you
  "yes" before every order. **Here the PASS from the risk gate is the approval**, so keep it in
  paper mode until you've watched it work.
- It uses Schwab (via salaryman) instead of Alpaca.
- Bars come from Schwab's price history instead of Yahoo.
- Not ported: news, earnings analyst, congressional trades, Monte-Carlo replay and the 5,000-symbol
  universe scan. Those are research tools, and they're included as Claude skills instead
  (`day-trader-skills.zip`).
- The NYSE calendar covers 2026–2027. Add the next year's holidays to `NYSE_HOLIDAYS` /
  `NYSE_EARLY_CLOSE` in `lib/day-trader.ts`.

Day trading loses most people money. These rules keep each loss and each day's losses small. They don't
make a trade win.
