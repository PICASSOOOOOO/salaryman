# Custom Rules trading strategy (`custom_rules`)

A per-user strategy for the thinkorswim / Schwab trading bot. Each bot saves
its own watchlist, entry rules, exit rules and sizing in
`bot_trade_strategies.parameters`, and the existing engine handles the rest
(paper/live mode, risk checks, stop-loss, trailing stop, kill switch, trade log).

## Files

| File | What it does |
|---|---|
| `artifacts/api-server/src/lib/custom-strategy.ts` | Settings shape, validation, indicators, rule evaluation, signal. **Start here to extend.** |
| `artifacts/api-server/src/lib/trading-strategies.ts` | Registers `custom_rules` in `STRATEGY_RUNNERS`; runners now receive saved `parameters`. |
| `artifacts/api-server/src/lib/thinkorswim-connector.ts` | Per-strategy watchlists, no stacking of open entries, exit rules, configurable take-profit. |
| `artifacts/api-server/src/routes/trading.ts` | Rejects invalid `custom_rules` settings on save (HTTP 400 with a readable message). |
| `artifacts/api-server/src/__tests__/custom-strategy.test.ts` | Unit tests (`pnpm --filter @workspace/api-server test custom-strategy`). |

## Saving a strategy for a bot

`POST /api/bots/:id/trading/strategies`

```json
{
  "strategyType": "custom_rules",
  "enabled": true,
  "maxPositionSize": 2000,
  "stopLossPercent": 2,
  "trailingStopPercent": 0,
  "parameters": {
    "watchlist": ["SPY", "QQQ", "AAPL"],
    "entry": {
      "match": "all",
      "rules": [
        { "left": { "indicator": "ema", "period": 9 }, "op": "crosses_above", "right": { "indicator": "ema", "period": 21 } },
        { "left": { "indicator": "rsi", "period": 14 }, "op": "<", "right": 70 }
      ]
    },
    "exit": {
      "match": "any",
      "rules": [
        { "left": { "indicator": "ema", "period": 9 }, "op": "crosses_below", "right": { "indicator": "ema", "period": 21 } }
      ]
    },
    "dollarsPerTrade": 1000,
    "takeProfitPercent": 3
  }
}
```

Reads as: *buy SPY/QQQ/AAPL when the 9 EMA crosses above the 21 EMA and RSI is
under 70; sell when the 9 EMA crosses back below the 21, at +3%, or at the 2%
stop-loss. Spend about $1,000 per trade, never more than $2,000.*

### Settings

| Field | Notes |
|---|---|
| `watchlist` | Up to 25 symbols. Upper-cased and de-duplicated on save. |
| `entry` / `exit` | `match`: `"all"` (AND) or `"any"` (OR); 1–10 `rules`. `exit` is optional. |
| rule `op` | `>`, `<`, `>=`, `<=`, `crosses_above`, `crosses_below` (vs. the previous candle). |
| rule `right` | Another indicator, or a plain number (e.g. `30`). |
| indicators | `price`, `sma`, `ema`, `rsi`, `vwap`, `bb_upper`, `bb_lower`, `volume`, `volume_sma` (each with optional `period`). |
| `quantity` / `dollarsPerTrade` | Pick one. If neither is set, the bot uses the full `maxPositionSize`. Always capped by `maxPositionSize`. |
| `takeProfitPercent` | Default 2. This now applies to any strategy that sets it. |
| `allowExtendedHours` | Trade pre/post-market. |

### Behavior

- Long-only: entries are BUY orders; exits close the position.
- One open position per symbol per bot. A symbol won't be bought again until its trade is closed.
- The engine runs every 5 minutes on 5-minute candles from the current day
  (about 78 bars by the close). Indicators that need more bars than that, such
  as a 200-period SMA early in the session, report "not enough data", and those
  rules count as false. The bot does not trade on missing data.
- Starts in paper mode like every other strategy. Run it in paper mode first.

## Extending

- **New indicator:** add its name to `INDICATORS` and a `case` in `indicatorValue()`.
- **Short selling:** `customRulesSignal()` only returns BUY/HOLD today. Adding SELL entries also needs the
  open-position guard in the connector to treat shorts separately.
- **UI:** the Bot Factory trading "strategies" tab can POST the JSON above. Render the rule list as rows of
  *indicator · operator · indicator/number*, and show the 400 error message from the API when a save is rejected.
