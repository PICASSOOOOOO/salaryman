BEGIN;

ALTER TABLE "real_bank_connections"
  ALTER COLUMN "cached_total_usd_cents" DROP DEFAULT,
  ALTER COLUMN "cached_total_usd_cents" TYPE text USING "cached_total_usd_cents"::text,
  ALTER COLUMN "cached_total_usd_cents" SET DEFAULT '0';

ALTER TABLE "bot_trading_accounts"
  ALTER COLUMN "cached_balance" TYPE text USING "cached_balance"::text,
  ALTER COLUMN "cached_equity" TYPE text USING "cached_equity"::text,
  ALTER COLUMN "daily_pnl" DROP DEFAULT,
  ALTER COLUMN "daily_pnl" TYPE text USING "daily_pnl"::text,
  ALTER COLUMN "daily_pnl" SET DEFAULT '0';

ALTER TABLE "bot_broker_connections"
  ALTER COLUMN "cached_balance_native" TYPE text USING "cached_balance_native"::text,
  ALTER COLUMN "cached_equity_native" TYPE text USING "cached_equity_native"::text,
  ALTER COLUMN "daily_pnl_native" DROP DEFAULT,
  ALTER COLUMN "daily_pnl_native" TYPE text USING "daily_pnl_native"::text,
  ALTER COLUMN "daily_pnl_native" SET DEFAULT '0';

COMMIT;
