import { Router, type IRouter, type Request } from "express";
import { db, pledgePurchasesTable, donationsTable, agentProjectsTable, usersTable, botsTable } from "@workspace/db";
import { eq, sql } from "drizzle-orm";
import { openai } from "@workspace/integrations-openai-ai-server";
import { getOpenAiTextModel } from "../lib/openai-models";
import { isPlatformAdminEmail } from "../lib/plan";

const router: IRouter = Router();

// The monthly plans sold on /upgrade. Checkout is POST /stripe/create-checkout-session.
// (The Pledge Store that used to hold these was removed Dec 22, 2026; old links redirect to /upgrade.)
const PLANS = [
  {
    id: "membership_calll_home", category: "membership", name: "CALLL HOME",
    blurb: "Automated business calling and messaging for your organization.",
    effect: "Includes automated and predictive dialing, two-way SMS, campaigns, recordings, and the AI secretary — billed $100/month.",
    priceUsd: 100, subscriptionFeature: "phone_system", icon: "☎",
  },
  {
    id: "membership_pablo_prime", category: "membership", name: "PABLO PRIME",
    blurb: "The whole platform in one subscription.",
    effect: "Includes Pablo AI, the full Pixel Agent workforce, Live Listen, Screen Scan, Say This, and all CALLL HOME benefits — billed $200/month.",
    priceUsd: 200, subscriptionFeature: "claw_bot", icon: "👑",
  },
] as const;

router.get("/plans/catalog", (_req, res) => { res.json({ categories: ["membership"], items: PLANS }); });

function requireOwner(req: Request, res: any): string | null {
  const user = (req as any).isAuthenticated?.() ? (req as any).user : null;
  if (!user?.id) { res.status(401).json({ error: "Login required" }); return null; }
  if (!isPlatformAdminEmail(user.email)) { res.status(403).json({ error: "Owner access only" }); return null; }
  return user.id;
}

// ─── Admin: State of SALARYMAN overview (owner only) ─────────────────────────
async function buildOverview() {
  const [userCount] = await db.select({ c: sql<number>`count(*)::int` }).from(usersTable);
  const [botCount] = await db.select({ c: sql<number>`count(*)::int` }).from(botsTable);
  const [ventureCount] = await db.select({ c: sql<number>`count(*)::int` }).from(agentProjectsTable);
  const [liveVentures] = await db
    .select({ c: sql<number>`count(*)::int` })
    .from(agentProjectsTable)
    .where(eq(agentProjectsTable.status, "live"));

  const [purchaseAgg] = await db
    .select({
      count: sql<number>`count(*)::int`,
      cents: sql<number>`coalesce(sum(${pledgePurchasesTable.amountCents}), 0)::int`,
    })
    .from(pledgePurchasesTable)
    .where(eq(pledgePurchasesTable.status, "completed"));

  const [donationAgg] = await db
    .select({
      count: sql<number>`count(*)::int`,
      cents: sql<number>`coalesce(sum(${donationsTable.amountCents}), 0)::int`,
    })
    .from(donationsTable)
    .where(eq(donationsTable.status, "completed"));

  const byCategory = await db
    .select({
      category: pledgePurchasesTable.category,
      count: sql<number>`count(*)::int`,
      cents: sql<number>`coalesce(sum(${pledgePurchasesTable.amountCents}), 0)::int`,
    })
    .from(pledgePurchasesTable)
    .where(eq(pledgePurchasesTable.status, "completed"))
    .groupBy(pledgePurchasesTable.category);

  const purchaseCents = Number(purchaseAgg?.cents ?? 0);
  const donationCents = Number(donationAgg?.cents ?? 0);

  return {
    users: Number(userCount?.c ?? 0),
    bots: Number(botCount?.c ?? 0),
    ventures: Number(ventureCount?.c ?? 0),
    liveVentures: Number(liveVentures?.c ?? 0),
    purchases: Number(purchaseAgg?.count ?? 0),
    purchaseRevenueCents: purchaseCents,
    donationRevenueCents: donationCents,
    totalRevenueCents: purchaseCents + donationCents,
    byCategory,
  };
}

router.get("/platform/overview", async (req, res) => {
  const userId = requireOwner(req, res);
  if (!userId) return;
  try {
    const overview = await buildOverview();
    res.json(overview);
  } catch {
    res.status(500).json({ error: "Failed to build overview" });
  }
});

router.post("/platform/briefing", async (req, res) => {
  const userId = requireOwner(req, res);
  if (!userId) return;
  try {
    const o = await buildOverview();
    const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;
    const bossName = (req as any).user?.name || "Picasso";

    const facts =
      `Platform: SALARYMAN (the only project Picasso is running right now).\n` +
      `Registered users: ${o.users}.\n` +
      `Pixel agents in the world: ${o.bots}.\n` +
      `Ventures on the Command Deck: ${o.ventures} (${o.liveVentures} live).\n` +
      `Past one-time purchases: ${o.purchases}, revenue ${usd(o.purchaseRevenueCents)}.\n` +
      `Slush-fund / backer donations: revenue ${usd(o.donationRevenueCents)}.\n` +
      `Total real-money revenue: ${usd(o.totalRevenueCents)}.\n` +
      `Top past purchase categories: ${o.byCategory.map((c) => `${c.category} (${c.count})`).join(", ") || "none yet"}.`;

    const messages: Array<{ role: "system" | "user"; content: string }> = [
      {
        role: "system",
        content:
          "You are PABLO, the cigar-chewing AI mogul running SALARYMAN for the boss, Picasso. " +
          "You deliver a SPOKEN executive briefing read aloud by a voice engine: no markdown, no bullets, no headers, no emojis. " +
          "Open by addressing the boss by name, give a tight state-of-the-platform report — users, agents, ventures, and the money coming in through monthly plans and backers. " +
          "Call out the strongest signal and the biggest gap, then close with one concrete move to drive revenue. Keep it under 170 words, confident and direct.",
      },
      {
        role: "user",
        content: `Boss name: ${bossName}\nHere is the current state of SALARYMAN:\n${facts}\n\nGive me the spoken executive briefing.`,
      },
    ];

    let briefing = "";
    try {
      const completion = await openai.chat.completions.create({
        model: getOpenAiTextModel(),
        messages,
        max_completion_tokens: 700,
      });
      briefing = completion.choices[0]?.message?.content?.trim() ?? "";
    } catch {
      briefing = "";
    }

    if (!briefing) {
      const usd2 = (cents: number) => `$${(cents / 100).toFixed(0)}`;
      briefing = `State of SALARYMAN, ${bossName}. ${o.users} users on the books, ${o.bots} agents working, ${o.ventures} ventures on the deck with ${o.liveVentures} live. Past purchases and the backers have pulled in ${usd2(o.totalRevenueCents)} so far. It's our only play right now, so we push it. Get more agents deployed and more businesses on a plan. We build.`;
    }

    res.json({ briefing, overview: o });
  } catch {
    res.status(500).json({ error: "Failed to generate briefing" });
  }
}); 

export default router;
