# Order automation & stop controls (thinkorswim-style)

Salaryman's Schwab bots support the order types and automation traders use in
thinkorswim, built on Schwab's Trader API. Everything works in **paper mode**
(simulated against live quotes) and **live mode** (real orders at Schwab).

## What's included

| Feature | How |
|---|---|
| Order types | MARKET, LIMIT, STOP, STOP_LIMIT, TRAILING_STOP ($ or %), TRAILING_STOP_LIMIT, MARKET_ON_CLOSE, LIMIT_ON_CLOSE |
| Sides | BUY, SELL, SELL_SHORT, BUY_TO_COVER |
| Time in force | DAY, GOOD_TILL_CANCEL, FILL_OR_KILL, IMMEDIATE_OR_CANCEL |
| Sessions | NORMAL, AM (pre-market), PM (after-hours), SEAMLESS (all; Schwab requires LIMIT outside NORMAL) |
| Advanced | OCO, first-triggers (sequences), 1st-triggers-OCO, one-click bracket |
| Conditional orders | Submit a ticket when study conditions on a symbol become true (EMA/SMA/RSI/VWAP/Bollinger/volume rules) |
| Alerts | Fire a bot message when conditions become true; once, or repeating with a cooldown |
| Stops on bot trades | **Both**: every live bot entry carries a Schwab-side OCO (take-profit + stop or trailing stop), *and* the bot's own exits still run |

## Stops on both sides: how they work together

1. **Entry.** A live BUY from any strategy is sent as `TRIGGER → OCO`: market buy, then a GTC take-profit
   limit and a GTC stop (or trailing stop if `trailingStopPercent > 0`). The percentages come from the
   strategy's `stopLossPercent`, `trailingStopPercent` and `parameters.takeProfitPercent` (default 2).
   Set `parameters.brokerProtection = false` on a strategy to turn it off.
2. **Every scan.** The bot reads the bracket from Schwab. If Schwab's stop or target filled, the trade log
   is closed at Schwab's fill price (`STOP-LOSS (Schwab)` / `TAKE-PROFIT (Schwab)`). If the entry was
   rejected or cancelled, the trade is marked `cancelled`.
3. **Bot-side exit** (its own stop, trailing stop, take-profit or Custom Rules exit). The bot first
   **cancels the Schwab exits**, checks again, and only sells if none filled and none are still working.
   This prevents selling the same shares twice and accidentally opening a short.
4. **If Schwab returns no order ID** (possible on instant fills) the bot looks the order up in recent
   orders. If it still can't find it, Schwab's exits manage the position, and the bot doesn't close it itself.

The kill switch cancels working orders, pending conditional orders and paper tickets. **Stops already
protecting filled positions stay in place.** Only the entries that haven't filled yet are cancelled.

## API

All routes are under `/api`, need a logged-in owner, and need the bot's `trading_paper` or
`trading_execute` permission (live orders need `trading_execute`). New orders are refused while the kill
switch is on.

### Place an order: `POST /bots/:id/trading/orders`

Single order:
```json
{ "ticket": { "symbol": "AAPL", "side": "BUY", "quantity": 10, "type": "LIMIT", "limitPrice": 195.5, "duration": "DAY" } }
```

Trailing stop on shares you hold:
```json
{ "ticket": { "symbol": "AAPL", "side": "SELL", "quantity": 10, "type": "TRAILING_STOP",
  "trail": { "by": "percent", "amount": 3, "basis": "LAST" }, "duration": "GOOD_TILL_CANCEL" } }
```

OCO exit pair:
```json
{ "ticket": { "kind": "oco", "orders": [
  { "symbol": "AAPL", "side": "SELL", "quantity": 10, "type": "LIMIT", "limitPrice": 210, "duration": "GOOD_TILL_CANCEL" },
  { "symbol": "AAPL", "side": "SELL", "quantity": 10, "type": "STOP", "stopPrice": 190, "duration": "GOOD_TILL_CANCEL" } ] } }
```

1st triggers OCO (bracket), written out:
```json
{ "ticket": { "kind": "trigger",
  "first": { "symbol": "AAPL", "side": "BUY", "quantity": 10, "type": "LIMIT", "limitPrice": 195 },
  "then":  { "kind": "oco", "orders": [ { "...": "take-profit" }, { "...": "stop" } ] } } }
```

Or the shortcut (prices calculated from the entry / current price):
```json
{ "bracket": { "symbol": "AAPL", "quantity": 10, "entryType": "MARKET",
  "takeProfitPercent": 5, "stopLossPercent": 2 } }
```

Sequences nest triggers: `trigger(A, trigger(B, C))`. An OCO can't be the *first* part of a trigger
(Schwab doesn't accept it), so put OCO groups last. Max 6 orders and 4 levels per ticket.

`POST /bots/:id/trading/orders/preview` takes the same body, validates it and returns the exact Schwab
JSON without sending anything. Use it for an order-confirmation screen.

`GET /bots/:id/trading/orders?status=WORKING` lists tickets and their fills, and
`POST /bots/:id/trading/orders/:orderId/cancel` cancels every working part of a ticket.

### Conditional order: `POST /bots/:id/trading/conditional-orders`

```json
{ "symbol": "NVDA",
  "condition": { "match": "all", "rules": [
    { "left": { "indicator": "price" }, "op": "crosses_above", "right": { "indicator": "vwap" } },
    { "left": { "indicator": "rsi", "period": 14 }, "op": "<", "right": 70 } ] },
  "ticket": { "kind": "trigger",
    "first": { "symbol": "NVDA", "side": "BUY", "quantity": 5, "type": "MARKET" },
    "then":  { "symbol": "NVDA", "side": "SELL", "quantity": 5, "type": "TRAILING_STOP",
               "trail": { "by": "percent", "amount": 2 }, "duration": "GOOD_TILL_CANCEL" } },
  "expiresAt": "2026-12-31T21:00:00Z" }
```

Conditions use the same rule format as the Custom Rules strategy (`docs/trading/custom-strategy.md`).
Each conditional order fires once, then the ticket is placed and tracked under `/orders`.
`GET .../conditional-orders` shows `lastResult` (which rules passed on the last check), and
`POST .../conditional-orders/:coId/cancel` cancels one.

### Alerts: `POST /bots/:id/trading/alerts`

```json
{ "symbol": "SPY", "condition": { "match": "any", "rules": [
    { "left": { "indicator": "price" }, "op": "<", "right": { "indicator": "bb_lower", "period": 20 } } ] },
  "message": "SPY under lower Bollinger", "repeat": "always", "cooldownMinutes": 60 }
```

Alerts go to the bot as `[ALERT] …` messages, the same channel as `[TRADE_EXECUTED]`.
`PATCH .../alerts/:alertId` with `{ "status": "ACTIVE" | "DISABLED" }`, or `DELETE` it.

## Limits to know

- **Scan interval.** Conditions, alerts, paper fills and bot exits are checked on the bot's 5-minute
  scan. Live orders sitting at Schwab (limits, stops, trailing stops, OCO) trigger in real time, which is
  why the broker-side stops exist.
- **Paper fills** use the price at each scan, not exact ticks, and don't model partial fills, market
  holidays or short-borrow availability.
- **Options:** the advanced tickets are equity-only. The existing options strategies are unchanged.
- **Database:** run the migration `lib/db/drizzle/0097_trading_orders_conditional_alerts.sql`
  (or `pnpm --filter @workspace/db run push`) before starting the server.

## Files

| File | Role |
|---|---|
| `lib/order-ticket.ts` | Ticket model, validation, bracket builder, Schwab JSON |
| `lib/paper-order-sim.ts` | Paper fills, OCO / trigger lifecycle, DAY/GTC/FOK expiry |
| `lib/broker-order-tree.ts` | Reads Schwab order trees: fills, working exits, recovery of missing IDs |
| `lib/order-automation.ts` | Submit/cancel, per-scan tracking, conditional orders, alerts, bracket protection |
| `lib/thinkorswim-connector.ts` | Bot entries with Schwab brackets; bot-side exits that cancel broker exits first |
| `lib/trade-risk-manager.ts` | Kill switch also stops conditional + paper orders |
| `lib/schwab-api.ts` | `placeRawOrder`, `getOrder`, `getRecentOrdersRaw` |
| `routes/trading-orders.ts` | API above |
| `lib/db/src/schema/trading-orders.ts` + migration `0095` | `bot_orders`, `bot_conditional_orders`, `bot_trade_alerts` |
| `__tests__/order-engine.test.ts` | Ticket, simulator and Schwab-response tests |
