import { db, pledgePurchasesTable } from "@workspace/db";
import { and, eq } from "drizzle-orm";
import type Stripe from "stripe";
import { recordLegacyRecoveryEvent } from "./legacy-recovery";

/**
 * One-time purchases from the Pledge Store (removed Dec 22, 2026). Nothing new can be bought, but what people bought
 * stays theirs (`pledge_purchases` still unlocks features, see lib/plan.ts), and a payment still in flight at Stripe
 * settles or fails here. Only a row leaving "pending" counts, so repeated webhooks do nothing.
 */
export async function settlePastPurchase(event: Stripe.Event): Promise<void> {
  const session = event.data.object as Stripe.Checkout.Session;
  if (session.metadata?.type !== "pledge" || !session.id) return;
  const pending = and(eq(pledgePurchasesTable.stripeSessionId, session.id), eq(pledgePurchasesTable.status, "pending"));
  if (event.type === "checkout.session.async_payment_failed" || event.type === "checkout.session.expired") {
    await db.update(pledgePurchasesTable).set({ status: event.type === "checkout.session.expired" ? "expired" : "failed" }).where(pending);
    return;
  }
  if (event.type !== "checkout.session.completed" && event.type !== "checkout.session.async_payment_succeeded") return;
  if (session.payment_status !== "paid") return;
  const [row] = await db.update(pledgePurchasesTable).set({ status: "completed" }).where(pending).returning();
  if (!row) return;
  await recordLegacyRecoveryEvent({
    userId: row.userId,
    eventKey: `pledge:session:${session.id}`,
    kind: "pledge_entitlement",
    itemId: row.itemId,
    payload: { category: row.category, name: row.name, amountCents: session.amount_total ?? 0, stripeSessionId: session.id },
  });
}
