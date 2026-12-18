import { eq } from "drizzle-orm";
import { cfSubmissionsTable, db, playerLedgerTable, type ServiceListing } from "@workspace/db";
import { creditFiat } from "./fiat-wallet";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Pay the worker on a gig from its locked pay. The caller holds the listing row
 * lock and lowers escrowFiat itself. A worker who is in custody with a debt has
 * the pay taken off the debt instead. Anything left over is still theirs.
 */
export async function payWorker(
  tx: Tx,
  row: ServiceListing,
  amountFiat: number,
  idempotencyKey?: string,
): Promise<{ routedToDebt: boolean; debtReduction: number }> {
  const workerId = row.claimerUserId;
  if (!workerId) throw new Error("gig has no worker");
  if (amountFiat <= 0) return { routedToDebt: false, debtReduction: 0 };

  const [ledger] = await tx.select().from(playerLedgerTable)
    .where(eq(playerLedgerTable.userId, workerId)).for("update").limit(1);
  const inCustody = !!ledger && ledger.debt > 0 && !!ledger.jailUntil
    && new Date(ledger.jailUntil).getTime() > Date.now();

  let payoff = 0;
  if (inCustody) {
    payoff = Math.min(amountFiat, ledger.debt);
    const newDebt = ledger.debt - payoff;
    await tx.update(playerLedgerTable).set({
      debt: newDebt,
      jailMinutesServed: ledger.jailMinutesServed + 1,
      lastCfWorkAt: new Date(),
      jailUntil: newDebt === 0 ? null : ledger.jailUntil,
    }).where(eq(playerLedgerTable.userId, workerId));
    await tx.insert(cfSubmissionsTable).values({
      userId: workerId,
      kind: "service_listing",
      body: `Service gig #${row.id}: ${row.title.slice(0, 80)}`,
      payload: {
        listingId: row.id,
        posterUserId: row.posterUserId,
        posterOrgId: row.posterOrgId ?? null,
        posterOrgName: row.posterOrgName ?? null,
        payFiat: amountFiat,
      },
      payoff,
      benefitingOrgId: row.posterOrgId ? String(row.posterOrgId) : null,
      benefitingOrgName: row.posterOrgName ?? null,
    });
  }
  // creditFiat opens a wallet if the worker has none, so the pay is never lost.
  if (amountFiat > payoff) {
    await creditFiat(tx, {
      userId: workerId,
      amountFiat: amountFiat - payoff,
      kind: "escrow_release",
      description: `ESCROW RELEASE: service gig #${row.id} — ${row.title.slice(0, 60)}`,
      idempotencyKey,
    });
  }
  return { routedToDebt: inCustody, debtReduction: payoff };
}
