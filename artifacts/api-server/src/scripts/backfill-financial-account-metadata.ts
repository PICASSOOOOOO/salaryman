import { inArray, sql } from "drizzle-orm";
import {
  botBrokerConnectionsTable,
  botTradingAccountsTable,
  db,
  pool,
  realBankConnectionsTable,
} from "@workspace/db";

async function run(): Promise<void> {
  if (process.env.NODE_ENV === "production") {
    throw new Error("This script is development-only; production backfills require a separately approved process.");
  }

  const apply = process.argv.includes("--apply");
  const realBankPending = await db.execute(sql`
    SELECT id FROM real_bank_connections
    WHERE (item_id IS NOT NULL AND item_id NOT LIKE 'app:v2:%')
       OR (institution_id IS NOT NULL AND institution_id NOT LIKE 'app:v2:%')
       OR (institution_name IS NOT NULL AND institution_name NOT LIKE 'app:v2:%')
       OR (last_error IS NOT NULL AND last_error NOT LIKE 'app:v2:%')
       OR cached_total_usd_cents NOT LIKE 'app:v2:%'
       OR jsonb_typeof(accounts) <> 'string'
       OR COALESCE(accounts #>> '{}', '') NOT LIKE 'app:v2:%'
    ORDER BY id
  `);
  const botTradingPending = await db.execute(sql`
    SELECT id FROM bot_trading_accounts
    WHERE (schwab_account_hash IS NOT NULL AND schwab_account_hash NOT LIKE 'app:v2:%')
       OR (schwab_account_number IS NOT NULL AND schwab_account_number NOT LIKE 'app:v2:%')
       OR (cached_balance IS NOT NULL AND cached_balance NOT LIKE 'app:v2:%')
       OR (cached_equity IS NOT NULL AND cached_equity NOT LIKE 'app:v2:%')
       OR daily_pnl NOT LIKE 'app:v2:%'
    ORDER BY id
  `);
  const brokerPending = await db.execute(sql`
    SELECT id FROM bot_broker_connections
    WHERE account_identifier IS NOT NULL AND account_identifier NOT LIKE 'app:v2:%'
       OR (cached_balance_native IS NOT NULL AND cached_balance_native NOT LIKE 'app:v2:%')
       OR (cached_equity_native IS NOT NULL AND cached_equity_native NOT LIKE 'app:v2:%')
       OR daily_pnl_native NOT LIKE 'app:v2:%'
    ORDER BY id
  `);

  const realBankIds = realBankPending.rows.map((row) => Number((row as { id: number }).id));
  const botTradingIds = botTradingPending.rows.map((row) => Number((row as { id: number }).id));
  const brokerIds = brokerPending.rows.map((row) => Number((row as { id: number }).id));
  const counts = {
    bankConnections: realBankIds.length,
    schwabAccounts: botTradingIds.length,
    brokerConnections: brokerIds.length,
  };

  if (!apply) {
    console.log(
      `Dry run: ${counts.bankConnections} bank connections, ${counts.schwabAccounts} Schwab accounts, and ${counts.brokerConnections} broker connections need encryption.`,
    );
    return;
  }

  const encryptedCounts = await db.transaction(async (tx) => {
    if (realBankIds.length) {
      const rows = await tx.select({
        id: realBankConnectionsTable.id,
        itemId: realBankConnectionsTable.itemId,
        institutionId: realBankConnectionsTable.institutionId,
        institutionName: realBankConnectionsTable.institutionName,
        accounts: realBankConnectionsTable.accounts,
        lastError: realBankConnectionsTable.lastError,
        cachedTotalUsdCents: realBankConnectionsTable.cachedTotalUsdCents,
      }).from(realBankConnectionsTable)
        .where(inArray(realBankConnectionsTable.id, realBankIds))
        .for("update");
      for (const row of rows) {
        await tx.update(realBankConnectionsTable).set({
          itemId: row.itemId,
          institutionId: row.institutionId,
          institutionName: row.institutionName,
          accounts: row.accounts,
          lastError: row.lastError,
          cachedTotalUsdCents: row.cachedTotalUsdCents,
        }).where(sql`${realBankConnectionsTable.id} = ${row.id}`);
      }
    }

    if (botTradingIds.length) {
      const rows = await tx.select({
        id: botTradingAccountsTable.id,
        schwabAccountHash: botTradingAccountsTable.schwabAccountHash,
        schwabAccountNumber: botTradingAccountsTable.schwabAccountNumber,
        cachedBalance: botTradingAccountsTable.cachedBalance,
        cachedEquity: botTradingAccountsTable.cachedEquity,
        dailyPnl: botTradingAccountsTable.dailyPnl,
      }).from(botTradingAccountsTable)
        .where(inArray(botTradingAccountsTable.id, botTradingIds))
        .for("update");
      for (const row of rows) {
        await tx.update(botTradingAccountsTable).set({
          schwabAccountHash: row.schwabAccountHash,
          schwabAccountNumber: row.schwabAccountNumber,
          cachedBalance: row.cachedBalance,
          cachedEquity: row.cachedEquity,
          dailyPnl: row.dailyPnl,
        }).where(sql`${botTradingAccountsTable.id} = ${row.id}`);
      }
    }

    if (brokerIds.length) {
      const rows = await tx.select({
        id: botBrokerConnectionsTable.id,
        accountIdentifier: botBrokerConnectionsTable.accountIdentifier,
        cachedBalanceNative: botBrokerConnectionsTable.cachedBalanceNative,
        cachedEquityNative: botBrokerConnectionsTable.cachedEquityNative,
        dailyPnlNative: botBrokerConnectionsTable.dailyPnlNative,
      }).from(botBrokerConnectionsTable)
        .where(inArray(botBrokerConnectionsTable.id, brokerIds))
        .for("update");
      for (const row of rows) {
        await tx.update(botBrokerConnectionsTable).set({
          accountIdentifier: row.accountIdentifier,
          cachedBalanceNative: row.cachedBalanceNative,
          cachedEquityNative: row.cachedEquityNative,
          dailyPnlNative: row.dailyPnlNative,
        }).where(sql`${botBrokerConnectionsTable.id} = ${row.id}`);
      }
    }

    return {
      bankConnections: realBankIds.length,
      schwabAccounts: botTradingIds.length,
      brokerConnections: brokerIds.length,
    };
  });

  console.log(
    `Encrypted ${encryptedCounts.bankConnections} bank connections, ${encryptedCounts.schwabAccounts} Schwab accounts, and ${encryptedCounts.brokerConnections} broker connections.`,
  );
}

run()
  .catch((error: unknown) => {
    console.error(
      "Financial account metadata backfill stopped safely; no account values were logged.",
      error instanceof Error ? error.name : "UnknownError",
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await pool.end();
  });
