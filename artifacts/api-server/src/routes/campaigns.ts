import { Router, type Request, type Response } from "express";
import { eq, desc, and, inArray, isNull, or, sql } from "drizzle-orm";
import { openai } from "@workspace/integrations-openai-ai-server";
import { getOpenAiTextModel } from "../lib/openai-models";
import {
  db,
  emailCampaignsTable,
  emailCampaignRecipientsTable,
  smsCampaignsTable,
  smsCampaignRecipientsTable,
  smsConversationsTable,
  smsMessagesTable,
  contactsTable,
  contactChannelPrefsTable,
  notificationsTable,
  phoneNumbersTable,
} from "@workspace/db";
import { getUncachableResendClient } from "../lib/resend-client";
import { hasFeature } from "../lib/plan";
import { recordTelephonyActivity, resolveOrgForUser } from "../lib/crm-recorder";
import { sendSmsMessage } from "../lib/telephony-service";
import { toE164 } from "../lib/phone";
import { resolveUserCountry } from "../lib/phone-context";
import { canUsePlatformTwilio } from "../lib/platform-twilio-access";
import { hasRecordedSmsMarketingPermission } from "../lib/campaign-consent";
import { verifyEmailOptOut } from "../lib/email-opt-out";
import { validateTwilioWebhook } from "../lib/twilio-webhook-signature";
import { consumeRequestRateLimit } from "../lib/request-rate-limit";
import {
  contactEmailIndexCandidates,
  contactPhoneIndexCandidates,
  normalizedEmailLookup,
  normalizedPhoneLookup,
} from "../lib/crm-data-indexes";

const router = Router();

async function requireAuth(req: Request, res: Response): Promise<string | null> {
  if (!req.isAuthenticated || !req.isAuthenticated()) {
    res.status(401).json({ error: "Login required" });
    return null;
  }
  const userId = (req.user as { id: string } | undefined)?.id ?? null;
  if (!userId) return null;
  const has = await hasFeature(userId, req.user?.email, "phone_system");
  if (!has) {
    res.status(403).json({ error: "CALLL HOME subscription required ($50/mo)", feature: "phone_system", price: 50, upgrade: "/pricing" });
    return null;
  }
  if (!(await canUsePlatformTwilio(userId, req.user?.email))) {
    res.status(403).json({ error: "Platform phone system is restricted to authorized organizations.", code: "TWILIO_ORG_RESTRICTED" });
    return null;
  }
  return userId;
}

async function requireSmsMarketingAccess(req: Request, res: Response): Promise<string | null> {
  const userId = await requireAuth(req, res);
  if (!userId) return null;
  if (!(await hasFeature(userId, req.user?.email, "phone_advanced"))) {
    res.status(403).json({ error: "SMS marketing requires a Custom CALLL HOME plan.", feature: "phone_advanced", upgrade: "/pricing" });
    return null;
  }
  return userId;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ─────────────────────────────────────────────────────────────────────────────
// EMAIL CAMPAIGNS
// ─────────────────────────────────────────────────────────────────────────────

router.get("/campaigns/email", async (req: Request, res: Response) => {
  const userId = await requireAuth(req, res);
  if (!userId) return;
  try {
    const campaigns = await db
      .select()
      .from(emailCampaignsTable)
      .where(eq(emailCampaignsTable.userId, userId))
      .orderBy(desc(emailCampaignsTable.createdAt));
    res.json({ campaigns });
  } catch (err: any) {
    console.error("[campaigns] email list error:", err.message);
    res.status(500).json({ error: "Failed to fetch campaigns" });
  }
});

router.get("/campaigns/email/unsubscribe", handleEmailUnsubscribe);

router.get("/campaigns/email/:id", async (req: Request, res: Response) => {
  const userId = await requireAuth(req, res);
  if (!userId) return;
  try {
    const [campaign] = await db
      .select()
      .from(emailCampaignsTable)
      .where(and(eq(emailCampaignsTable.id, Number(req.params.id)), eq(emailCampaignsTable.userId, userId)));
    if (!campaign) { res.status(404).json({ error: "Not found" }); return; }
    const recipients = await db
      .select()
      .from(emailCampaignRecipientsTable)
      .where(eq(emailCampaignRecipientsTable.campaignId, campaign.id))
      .limit(500);
    res.json({ campaign, recipients });
  } catch (err: any) {
    console.error("[campaigns] email get error:", err.message);
    res.status(500).json({ error: "Failed to fetch campaign" });
  }
});

router.post("/campaigns/email", async (req: Request, res: Response) => {
  const userId = await requireAuth(req, res);
  if (!userId) return;
  const { name, subject, previewText, htmlBody, textBody, fromName, replyTo, scheduledAt, recipientFilter } = req.body;
  if (!name?.trim()) { res.status(400).json({ error: "Campaign name required" }); return; }
  try {
    const [campaign] = await db
      .insert(emailCampaignsTable)
      .values({
        userId,
        name: name.trim(),
        subject: subject?.trim() || "",
        previewText: previewText?.trim() || "",
        htmlBody: htmlBody || "",
        textBody: textBody || "",
        fromName: fromName?.trim() || "",
        replyTo: replyTo?.trim() || "",
        status: "draft",
        scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
        recipientFilter: recipientFilter || {},
      })
      .returning();
    res.json({ campaign });
  } catch (err: any) {
    console.error("[campaigns] email create error:", err.message);
    res.status(500).json({ error: "Failed to create campaign" });
  }
});

router.put("/campaigns/email/:id", async (req: Request, res: Response) => {
  const userId = await requireAuth(req, res);
  if (!userId) return;
  const { name, subject, previewText, htmlBody, textBody, fromName, replyTo, scheduledAt, recipientFilter, status } = req.body;
  try {
    const [existing] = await db
      .select()
      .from(emailCampaignsTable)
      .where(and(eq(emailCampaignsTable.id, Number(req.params.id)), eq(emailCampaignsTable.userId, userId)));
    if (!existing) { res.status(404).json({ error: "Not found" }); return; }
    if (existing.status === "sent") { res.status(400).json({ error: "Cannot edit a sent campaign" }); return; }

    const updates: Partial<typeof emailCampaignsTable.$inferInsert> = { updatedAt: new Date() };
    if (name !== undefined) updates.name = name.trim();
    if (subject !== undefined) updates.subject = subject.trim();
    if (previewText !== undefined) updates.previewText = previewText.trim();
    if (htmlBody !== undefined) updates.htmlBody = htmlBody;
    if (textBody !== undefined) updates.textBody = textBody;
    if (fromName !== undefined) updates.fromName = fromName.trim();
    if (replyTo !== undefined) updates.replyTo = replyTo.trim();
    if (scheduledAt !== undefined) updates.scheduledAt = scheduledAt ? new Date(scheduledAt) : null;
    if (recipientFilter !== undefined) updates.recipientFilter = recipientFilter;
    if (status !== undefined && ["draft", "scheduled"].includes(status)) updates.status = status;

    const [campaign] = await db
      .update(emailCampaignsTable)
      .set(updates)
      .where(eq(emailCampaignsTable.id, existing.id))
      .returning();
    res.json({ campaign });
  } catch (err: any) {
    console.error("[campaigns] email update error:", err.message);
    res.status(500).json({ error: "Failed to update campaign" });
  }
});

router.delete("/campaigns/email/:id", async (req: Request, res: Response) => {
  const userId = await requireAuth(req, res);
  if (!userId) return;
  try {
    await db
      .delete(emailCampaignsTable)
      .where(and(eq(emailCampaignsTable.id, Number(req.params.id)), eq(emailCampaignsTable.userId, userId)));
    res.json({ ok: true });
  } catch (err: any) {
    console.error("[campaigns] email delete error:", err.message);
    res.status(500).json({ error: "Failed to delete campaign" });
  }
});

router.post("/campaigns/email/:id/send", async (req: Request, res: Response) => {
  const userId = await requireAuth(req, res);
  if (!userId) return;
  const { test, testEmail } = req.body;

  try {
    const [campaign] = await db
      .select()
      .from(emailCampaignsTable)
      .where(and(eq(emailCampaignsTable.id, Number(req.params.id)), eq(emailCampaignsTable.userId, userId)));
    if (!campaign) { res.status(404).json({ error: "Not found" }); return; }
    if (!campaign.subject?.trim()) { res.status(400).json({ error: "Subject line required" }); return; }
    if (!campaign.htmlBody?.trim()) { res.status(400).json({ error: "Email body required" }); return; }

    const { client, fromEmail } = await getUncachableResendClient();

    if (test) {
      const email = testEmail || (req.user as any)?.email;
      if (!email) { res.status(400).json({ error: "Test email address required" }); return; }
      await client.emails.send({
        from: campaign.fromName ? `${campaign.fromName} <${fromEmail}>` : fromEmail,
        to: email,
        subject: `[TEST] ${campaign.subject}`,
        html: campaign.htmlBody,
        text: campaign.textBody || undefined,
        replyTo: campaign.replyTo || undefined,
      });
      res.json({ ok: true, message: `Test email sent to ${email}` });
      return;
    }

    if (campaign.status === "sent") { res.status(400).json({ error: "Campaign already sent" }); return; }

    const contacts = await db
      .select()
      .from(contactsTable)
      .where(eq(contactsTable.userId, userId));

    const filter = (campaign.recipientFilter as any) || {};
    let eligible = contacts.filter((c) => c.email && c.email.trim() !== "");
    if (filter.tag) eligible = eligible.filter((c) => c.tag === filter.tag);
    if (filter.dealStage) eligible = eligible.filter((c) => c.dealStage === filter.dealStage);

    if (eligible.length === 0) {
      res.status(400).json({ error: "No eligible recipients with email addresses" });
      return;
    }

    const unsubscribedPrefs = await db
      .select()
      .from(contactChannelPrefsTable)
      .where(and(
        eq(contactChannelPrefsTable.userId, userId),
        or(
          eq(contactChannelPrefsTable.emailOptIn, false),
          sql`${contactChannelPrefsTable.emailOptedOutAt} IS NOT NULL`,
        ),
      ));
    const unsubscribedContactIds = new Set(unsubscribedPrefs.map((p) => p.contactId));
    eligible = eligible.filter((c) => !unsubscribedContactIds.has(c.id));

    await db
      .update(emailCampaignsTable)
      .set({ status: "sending", totalRecipients: eligible.length, updatedAt: new Date() })
      .where(eq(emailCampaignsTable.id, campaign.id));

    res.json({ ok: true, total: eligible.length, message: `Sending to ${eligible.length} recipients...` });

    (async () => {
      let sent = 0;
      let failed = 0;
      for (const contact of eligible) {
        try {
          const unsubUrl = `${process.env.APP_URL || ""}/api/campaigns/email/unsubscribe?email=${encodeURIComponent(contact.email)}&campaignId=${campaign.id}`;
          const html = campaign.htmlBody + `\n<p style="font-size:11px;color:#999;margin-top:24px;">Don't want these emails? <a href="${unsubUrl}" style="color:#999;">Unsubscribe</a></p>`;
          const result = await client.emails.send({
            from: campaign.fromName ? `${campaign.fromName} <${fromEmail}>` : fromEmail,
            to: contact.email,
            subject: campaign.subject,
            html,
            text: campaign.textBody || undefined,
            replyTo: campaign.replyTo || undefined,
          });
          await db.insert(emailCampaignRecipientsTable).values({
            campaignId: campaign.id,
            contactId: contact.id,
            email: contact.email,
            name: contact.name,
            status: "sent",
            resendMessageId: (result as any)?.data?.id || null,
          });
          sent++;
        } catch {
          console.error("[campaigns] email send failed");
          await db.insert(emailCampaignRecipientsTable).values({
            campaignId: campaign.id,
            contactId: contact.id,
            email: contact.email,
            name: contact.name,
            status: "failed",
          });
          failed++;
        }
        await sleep(50);
      }
      await db
        .update(emailCampaignsTable)
        .set({ status: "sent", totalSent: sent, sentAt: new Date(), updatedAt: new Date() })
        .where(eq(emailCampaignsTable.id, campaign.id));

      try {
        await db.insert(notificationsTable).values({
          userId: campaign.userId,
          type: "campaign_complete",
          title: `Email campaign "${campaign.name}" sent`,
          body: `${sent} delivered, ${failed} failed out of ${sent + failed} total.`,
          link: `/phone/campaigns`,
        });
      } catch {}
    })();
  } catch (err: any) {
    console.error("[campaigns] email send error:", err.message);
    res.status(500).json({ error: err.message || "Failed to send campaign" });
  }
});

async function handleEmailUnsubscribe(req: Request, res: Response): Promise<void> {
  const { email, campaignId, userId, signature } = req.query as {
    email?: string;
    campaignId?: string;
    userId?: string;
    signature?: string;
  };
  if (!email?.trim()) { res.status(400).send("Invalid unsubscribe link"); return; }
  try {
    let ownerId: string | null = null;
    if (userId && signature && verifyEmailOptOut(userId, email, signature)) {
      ownerId = userId;
    } else if (campaignId && /^\d+$/.test(campaignId)) {
      const [campaign] = await db
        .select({ userId: emailCampaignsTable.userId })
        .from(emailCampaignsTable)
        .where(eq(emailCampaignsTable.id, Number(campaignId)))
        .limit(1);
      ownerId = campaign?.userId ?? null;
    }
    if (!ownerId) {
      res.status(400).send("Invalid unsubscribe link");
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const campaignIds = await db
      .select({ id: emailCampaignsTable.id })
      .from(emailCampaignsTable)
      .where(eq(emailCampaignsTable.userId, ownerId));
    if (campaignIds.length) {
      await db
        .update(emailCampaignRecipientsTable)
        .set({ unsubscribedAt: new Date(), status: "unsubscribed" })
        .where(and(
          sql`lower(trim(${emailCampaignRecipientsTable.email})) = ${normalizedEmail}`,
          inArray(emailCampaignRecipientsTable.campaignId, campaignIds.map((campaign) => campaign.id)),
        ));
    }

    const emailCandidates = contactEmailIndexCandidates(normalizedEmail);
    const indexedContacts = emailCandidates.length
      ? await db.select({ id: contactsTable.id }).from(contactsTable).where(and(
          eq(contactsTable.userId, ownerId),
          inArray(contactsTable.emailIndex, emailCandidates),
        ))
      : [];
    const legacyContacts = indexedContacts.length
      ? []
      : await db.select({ id: contactsTable.id, email: contactsTable.email })
          .from(contactsTable)
          .where(and(
            eq(contactsTable.userId, ownerId),
            isNull(contactsTable.emailIndex),
          ));
    const contacts = [
      ...indexedContacts,
      ...legacyContacts.filter((contact) =>
        normalizedEmailLookup(contact.email) === normalizedEmail,
      ),
    ];
    const contactIds = contacts.map((contact) => contact.id);
    if (contactIds.length) {
      const now = new Date();
      const existingPrefs = await db
        .select({ contactId: contactChannelPrefsTable.contactId })
        .from(contactChannelPrefsTable)
        .where(and(
          eq(contactChannelPrefsTable.userId, ownerId),
          inArray(contactChannelPrefsTable.contactId, contactIds),
        ));
      const existingIds = new Set(existingPrefs.map((pref) => pref.contactId));
      await db
        .update(contactChannelPrefsTable)
        .set({ emailOptIn: false, emailOptedOutAt: now, updatedAt: now })
        .where(and(
          eq(contactChannelPrefsTable.userId, ownerId),
          inArray(contactChannelPrefsTable.contactId, contactIds),
        ));
      const missingContactIds = contactIds.filter((contactId) => !existingIds.has(contactId));
      if (missingContactIds.length) {
        await db.insert(contactChannelPrefsTable).values(missingContactIds.map((contactId) => ({
          userId: ownerId!,
          contactId,
          emailOptIn: false,
          emailOptedOutAt: now,
        })));
      }
    }

    res.send(`<html><body style="font-family:sans-serif;text-align:center;padding:40px;background:#09090b;color:#e4e4e7"><h2>Unsubscribed</h2><p style="color:#a1a1aa">You've been removed from this mailing list.</p></body></html>`);
  } catch (err: any) {
    console.error("[campaigns] unsubscribe error:", err.message);
    res.status(500).send("Error processing unsubscribe");
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// SMS CAMPAIGNS
// ─────────────────────────────────────────────────────────────────────────────

router.get("/campaigns/sms", async (req: Request, res: Response) => {
  const userId = await requireSmsMarketingAccess(req, res);
  if (!userId) return;
  try {
    const campaigns = await db
      .select()
      .from(smsCampaignsTable)
      .where(eq(smsCampaignsTable.userId, userId))
      .orderBy(desc(smsCampaignsTable.createdAt));
    res.json({ campaigns });
  } catch (err: any) {
    console.error("[campaigns] sms list error:", err.message);
    res.status(500).json({ error: "Failed to fetch SMS campaigns" });
  }
});

router.get("/campaigns/sms/audience", async (req: Request, res: Response) => {
  const userId = await requireSmsMarketingAccess(req, res);
  if (!userId) return;
  try {
    const contacts = await db.select({
      id: contactsTable.id,
      name: contactsTable.name,
      phone: contactsTable.phone,
      tag: contactsTable.tag,
      dealStage: contactsTable.dealStage,
    }).from(contactsTable)
      .where(eq(contactsTable.userId, userId))
      .orderBy(desc(contactsTable.id))
      .limit(500);
    const ids = contacts.map((contact) => contact.id);
    const rows = ids.length
      ? await db.select().from(contactChannelPrefsTable)
        .where(and(
          eq(contactChannelPrefsTable.userId, userId),
          inArray(contactChannelPrefsTable.contactId, ids),
        ))
        .orderBy(desc(contactChannelPrefsTable.updatedAt))
      : [];
    const latest = new Map<number, typeof rows[number]>();
    for (const row of rows) {
      if (!latest.has(row.contactId)) latest.set(row.contactId, row);
    }
    res.json({
      contacts: contacts.map((contact) => {
        const preference = latest.get(contact.id);
        return {
          ...contact,
          smsOptIn: preference?.smsOptIn ?? false,
          smsConsentedAt: preference?.smsConsentedAt ?? null,
          smsOptedOutAt: preference?.smsOptedOutAt ?? null,
        };
      }),
    });
  } catch (err: any) {
    console.error("[campaigns] sms audience error:", err.message);
    res.status(500).json({ error: "Failed to load SMS campaign audience" });
  }
});

router.get("/campaigns/sms/:id", async (req: Request, res: Response) => {
  const userId = await requireSmsMarketingAccess(req, res);
  if (!userId) return;
  try {
    const [campaign] = await db
      .select()
      .from(smsCampaignsTable)
      .where(and(eq(smsCampaignsTable.id, Number(req.params.id)), eq(smsCampaignsTable.userId, userId)));
    if (!campaign) { res.status(404).json({ error: "Not found" }); return; }
    const recipients = await db
      .select()
      .from(smsCampaignRecipientsTable)
      .where(eq(smsCampaignRecipientsTable.campaignId, campaign.id))
      .limit(500);
    res.json({ campaign, recipients });
  } catch (err: any) {
    console.error("[campaigns] sms get error:", err.message);
    res.status(500).json({ error: "Failed to fetch SMS campaign" });
  }
});

router.post("/campaigns/sms", async (req: Request, res: Response) => {
  const userId = await requireSmsMarketingAccess(req, res);
  if (!userId) return;
  const { name, messageBody, scheduledAt, recipientFilter } = req.body;
  if (!name?.trim()) { res.status(400).json({ error: "Campaign name required" }); return; }
  try {
    const [campaign] = await db
      .insert(smsCampaignsTable)
      .values({
        userId,
        name: name.trim(),
        messageBody: messageBody || "",
        status: "draft",
        scheduledAt: scheduledAt ? new Date(scheduledAt) : null,
        recipientFilter: recipientFilter || {},
      })
      .returning();
    res.json({ campaign });
  } catch (err: any) {
    console.error("[campaigns] sms create error:", err.message);
    res.status(500).json({ error: "Failed to create SMS campaign" });
  }
});

router.put("/campaigns/sms/:id", async (req: Request, res: Response) => {
  const userId = await requireSmsMarketingAccess(req, res);
  if (!userId) return;
  const { name, messageBody, scheduledAt, recipientFilter, status } = req.body;
  try {
    const [existing] = await db
      .select()
      .from(smsCampaignsTable)
      .where(and(eq(smsCampaignsTable.id, Number(req.params.id)), eq(smsCampaignsTable.userId, userId)));
    if (!existing) { res.status(404).json({ error: "Not found" }); return; }
    if (existing.status === "sent") { res.status(400).json({ error: "Cannot edit a sent campaign" }); return; }

    const updates: Partial<typeof smsCampaignsTable.$inferInsert> = { updatedAt: new Date() };
    if (name !== undefined) updates.name = name.trim();
    if (messageBody !== undefined) updates.messageBody = messageBody;
    if (scheduledAt !== undefined) updates.scheduledAt = scheduledAt ? new Date(scheduledAt) : null;
    if (recipientFilter !== undefined) updates.recipientFilter = recipientFilter;
    if (status !== undefined && ["draft", "scheduled"].includes(status)) updates.status = status;

    const [campaign] = await db
      .update(smsCampaignsTable)
      .set(updates)
      .where(eq(smsCampaignsTable.id, existing.id))
      .returning();
    res.json({ campaign });
  } catch (err: any) {
    console.error("[campaigns] sms update error:", err.message);
    res.status(500).json({ error: "Failed to update SMS campaign" });
  }
});

router.delete("/campaigns/sms/:id", async (req: Request, res: Response) => {
  const userId = await requireSmsMarketingAccess(req, res);
  if (!userId) return;
  try {
    await db
      .delete(smsCampaignsTable)
      .where(and(eq(smsCampaignsTable.id, Number(req.params.id)), eq(smsCampaignsTable.userId, userId)));
    res.json({ ok: true });
  } catch (err: any) {
    console.error("[campaigns] sms delete error:", err.message);
    res.status(500).json({ error: "Failed to delete SMS campaign" });
  }
});

router.post("/campaigns/sms/:id/send", async (req: Request, res: Response) => {
  const userId = await requireSmsMarketingAccess(req, res);
  if (!userId) return;
  if (!(await consumeRequestRateLimit(`sms-campaign-send:${userId}`, 10, 60_000))) {
    res.status(429).json({ error: "Too many SMS campaign requests. Try again shortly." });
    return;
  }
  const { test, testPhone } = req.body ?? {};

  try {
    const [campaign] = await db
      .select()
      .from(smsCampaignsTable)
      .where(and(eq(smsCampaignsTable.id, Number(req.params.id)), eq(smsCampaignsTable.userId, userId)));
    if (!campaign) { res.status(404).json({ error: "Not found" }); return; }
    if (!campaign.messageBody?.trim()) { res.status(400).json({ error: "Message body required" }); return; }
    // Pin every campaign touch to the sender's owning organization rather than
    // relying on whichever membership happens to be resolved later.
    const campaignOrgId = (await resolveOrgForUser(userId))?.orgId ?? undefined;

    const [campaignSender] = await db
      .select({
        id: phoneNumbersTable.id,
        countryCode: phoneNumbersTable.countryCode,
      })
      .from(phoneNumbersTable)
      .where(and(
        eq(phoneNumbersTable.isActive, true),
        campaignOrgId
          ? or(eq(phoneNumbersTable.userId, userId), eq(phoneNumbersTable.orgId, campaignOrgId))
          : eq(phoneNumbersTable.userId, userId),
      ))
      .limit(1);
    if (!campaignSender) {
      res.status(400).json({ error: "Assign an active organization-owned Twilio number before starting an SMS campaign." });
      return;
    }
    const campaignCountry = campaignSender.countryCode || "US";

    if (test) {
      if (!testPhone) { res.status(400).json({ error: "Test phone number required" }); return; }
      const e164 = toE164(testPhone, campaignCountry);
      if (!e164) { res.status(400).json({ error: "Invalid phone number" }); return; }
      await sendSmsMessage({
        userId,
        userEmail: req.user?.email,
        orgId: campaignOrgId,
        phone: e164,
        body: `[TEST] ${campaign.messageBody}`,
        defaultCountry: campaignCountry,
        phoneNumberId: campaignSender.id,
      });
      res.json({ ok: true, message: `Test SMS sent to ${e164}` });
      return;
    }

    if (campaign.status !== "draft" && campaign.status !== "scheduled") {
      res.status(409).json({ error: "Campaign is already sending or has been sent." });
      return;
    }

    const contacts = await db
      .select()
      .from(contactsTable)
      .where(eq(contactsTable.userId, userId));

    const filter = (campaign.recipientFilter as any) || {};
    let eligible = contacts.filter((c) => c.phone && c.phone.trim() !== "");
    if (filter.tag) eligible = eligible.filter((c) => c.tag === filter.tag);
    if (filter.dealStage) eligible = eligible.filter((c) => c.dealStage === filter.dealStage);

    const campaignContactIds = eligible.map((contact) => contact.id);
    const campaignPrefs = campaignContactIds.length
      ? await db
      .select()
      .from(contactChannelPrefsTable)
      .where(and(
        eq(contactChannelPrefsTable.userId, userId),
        inArray(contactChannelPrefsTable.contactId, campaignContactIds),
      ))
      .orderBy(desc(contactChannelPrefsTable.updatedAt))
      : [];
    const latestPrefs = new Map<number, typeof campaignPrefs[number]>();
    for (const pref of campaignPrefs) {
      if (!latestPrefs.has(pref.contactId)) latestPrefs.set(pref.contactId, pref);
    }
    eligible = eligible.filter((contact) => hasRecordedSmsMarketingPermission(latestPrefs.get(contact.id)));

    if (eligible.length === 0) {
      res.status(400).json({ error: "No eligible recipients with phone numbers" });
      return;
    }

    const [claimedCampaign] = await db
      .update(smsCampaignsTable)
      .set({ status: "sending", totalRecipients: eligible.length, updatedAt: new Date() })
      .where(and(
        eq(smsCampaignsTable.id, campaign.id),
        eq(smsCampaignsTable.userId, userId),
        eq(smsCampaignsTable.status, campaign.status),
      ))
      .returning({ id: smsCampaignsTable.id });
    if (!claimedCampaign) {
      res.status(409).json({ error: "Campaign is already sending or has been sent." });
      return;
    }

    res.json({ ok: true, total: eligible.length, message: `Sending to ${eligible.length} recipients...` });

    (async () => {
      const { consumeUsage: _consumeUsage_cs } = await import("../lib/usage-meter");
      let sent = 0;
      let failed = 0;
      for (const contact of eligible) {
        const freshPrefs = await db
          .select()
          .from(contactChannelPrefsTable)
          .where(and(
            eq(contactChannelPrefsTable.userId, userId),
            eq(contactChannelPrefsTable.contactId, contact.id),
          ))
          .orderBy(desc(contactChannelPrefsTable.updatedAt))
          .limit(1);
        const freshPref = freshPrefs[0];
        if (!hasRecordedSmsMarketingPermission(freshPref)) {
          failed++;
          continue;
        }
        const e164 = toE164(contact.phone, campaignCountry);
        if (!e164) { failed++; continue; }
        const _gateSms = await _consumeUsage_cs(req.user?.id ?? "", req.user?.email, "sms_count", 1);
        if (!_gateSms.allowed) { failed++; continue; }
        try {
          const sentSms = await sendSmsMessage({
            userId: campaign.userId,
            userEmail: req.user?.email,
            orgId: campaignOrgId,
            phone: e164,
            body: campaign.messageBody,
            contactId: contact.id,
            contactName: contact.name,
            defaultCountry: campaignCountry,
            phoneNumberId: campaignSender.id,
          });
          await db.insert(smsCampaignRecipientsTable).values({
            campaignId: campaign.id,
            contactId: contact.id,
            phone: e164,
            name: contact.name,
            status: "sent",
            twilioMessageSid: sentSms.message.twilioMessageSid,
          });
          sent++;
        } catch {
          console.error("[campaigns] SMS send failed");
          await db.insert(smsCampaignRecipientsTable).values({
            campaignId: campaign.id,
            contactId: contact.id,
            phone: e164,
            name: contact.name,
            status: "failed",
          });
          failed++;
        }
        await sleep(100);
      }
      await db
        .update(smsCampaignsTable)
        .set({ status: "sent", totalSent: sent, sentAt: new Date(), updatedAt: new Date() })
        .where(eq(smsCampaignsTable.id, campaign.id));

      try {
        await db.insert(notificationsTable).values({
          userId: campaign.userId,
          type: "campaign_complete",
          title: `SMS campaign "${campaign.name}" sent`,
          body: `${sent} delivered, ${failed} failed out of ${sent + failed} total.`,
          link: `/phone/campaigns`,
        });
      } catch {}
    })();
  } catch (err: any) {
    console.error("[campaigns] sms send error:", err.message);
    res.status(500).json({ error: err.message || "Failed to send SMS campaign" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// DIRECT SMS CONVERSATIONS
// ─────────────────────────────────────────────────────────────────────────────

router.get("/sms/conversations", async (req: Request, res: Response) => {
  const userId = await requireAuth(req, res);
  if (!userId) return;
  try {
    const conversations = await db
      .select()
      .from(smsConversationsTable)
      .where(eq(smsConversationsTable.userId, userId))
      .orderBy(desc(smsConversationsTable.lastMessageAt));
    res.json({ conversations });
  } catch (err: any) {
    console.error("[sms] conversations error:", err.message);
    res.status(500).json({ error: "Failed to fetch conversations" });
  }
});

router.get("/sms/conversations/:id/messages", async (req: Request, res: Response) => {
  const userId = await requireAuth(req, res);
  if (!userId) return;
  try {
    const [conv] = await db
      .select()
      .from(smsConversationsTable)
      .where(and(eq(smsConversationsTable.id, Number(req.params.id)), eq(smsConversationsTable.userId, userId)));
    if (!conv) { res.status(404).json({ error: "Not found" }); return; }

    const messages = await db
      .select()
      .from(smsMessagesTable)
      .where(eq(smsMessagesTable.conversationId, conv.id))
      .orderBy(smsMessagesTable.createdAt)
      .limit(200);

    await db
      .update(smsConversationsTable)
      .set({ unreadCount: 0 })
      .where(eq(smsConversationsTable.id, conv.id));

    await db
      .update(smsMessagesTable)
      .set({ isRead: true })
      .where(and(eq(smsMessagesTable.conversationId, conv.id), eq(smsMessagesTable.isRead, false)));

    res.json({ conversation: conv, messages });
  } catch (err: any) {
    console.error("[sms] messages error:", err.message);
    res.status(500).json({ error: "Failed to fetch messages" });
  }
});

router.post("/sms/send", async (req: Request, res: Response) => {
  const userId = await requireAuth(req, res);
  if (!userId) return;
  if (!(await consumeRequestRateLimit(`sms-send:${userId}`, 10, 60_000))) {
    res.status(429).json({ error: "Too many SMS requests. Try again shortly." });
    return;
  }
  const { phone, body, contactId, contactName, countryCode } = req.body;
  if (!phone || !body?.trim()) { res.status(400).json({ error: "Phone and message body required" }); return; }

  const outboundCountry = typeof countryCode === "string" && /^[A-Za-z]{2}$/.test(countryCode)
    ? countryCode.toUpperCase()
    : "US";
  const e164 = toE164(phone, outboundCountry);
  if (!e164) { res.status(400).json({ error: "Invalid phone number" }); return; }

  const { checkAndEnforce, throttleResponse } = await import("../lib/usage-meter");
  const gate = await checkAndEnforce(userId, req.user?.email, "sms_count", 1);
  if (!gate.allowed) {
    res.status(429).json(throttleResponse("sms_count", gate.used, gate.limit));
    return;
  }

  try {
    // Outbound SMS lives in the shared telephony service so the manual route and
    // the CRM autopilot send + record identically (same CRM dedupe/side-effects).
    const { message, conversation } = await sendSmsMessage({
      userId,
      userEmail: req.user?.email,
      phone: e164,
      body,
      contactId,
      contactName,
      defaultCountry: outboundCountry,
    });
    res.json({ ok: true, message, conversation });
  } catch (err: any) {
    console.error("[sms] send error:", err.message);
    if (err.message?.includes("not configured")) {
      res.status(503).json({ error: "SMS not configured. Contact admin." });
    } else {
      res.status(500).json({ error: err.message || "Failed to send SMS" });
    }
  }
});

router.post("/sms/webhook/inbound", async (req: Request, res: Response) => {
  if (!validateTwilioWebhook(req)) { res.status(403).send("Invalid Twilio signature"); return; }
  try {
    const { From, To, Body, MessageSid } = req.body;
    if (!From || !Body) { res.status(400).send("Missing From or Body"); return; }

    const fromPhone = From;
    const toPhone = To;

    // This legacy inbound endpoint must use the same owning-number resolution
    // as the primary Twilio SMS webhook. Looking up a contact by raw phone
    // alone can select another user's contact (or "unknown"), which silently
    // prevents the shared CRM recorder from finding the owning organization.
    const { resolveTelephonyOwner } = await import("../lib/telephony-owner");
    const owner = await resolveTelephonyOwner({ destinationNumber: toPhone });
    const ownerUserId = owner?.userId ?? null;
    const ownerOrgId = owner?.orgId ?? (ownerUserId ? (await resolveOrgForUser(ownerUserId))?.orgId ?? null : null);
    const phoneCandidates = contactPhoneIndexCandidates(fromPhone);
    const contactOwnerFilter = ownerUserId ? [eq(contactsTable.userId, ownerUserId)] : [];
    const indexedContacts = phoneCandidates.length
      ? await db.select().from(contactsTable).where(and(
          ...contactOwnerFilter,
          inArray(contactsTable.phoneIndex, phoneCandidates),
        )).limit(1)
      : [];
    const legacyContacts = indexedContacts.length
      ? []
      : await db.select().from(contactsTable).where(and(
          ...contactOwnerFilter,
          isNull(contactsTable.phoneIndex),
        ));
    const contacts = indexedContacts.length
      ? indexedContacts
      : legacyContacts.filter((contact) =>
          normalizedPhoneLookup(contact.phone) === normalizedPhoneLookup(fromPhone),
        ).slice(0, 1);

    const contact = contacts[0];
    const conversationUserId = ownerUserId ?? contact?.userId ?? null;

    const [conv] = await db
      .select()
      .from(smsConversationsTable)
      .where(and(
        eq(smsConversationsTable.contactPhone, fromPhone),
        ...(conversationUserId ? [eq(smsConversationsTable.userId, conversationUserId)] : []),
      ))
      .limit(1);

    let conversation = conv;
    if (!conversation) {
      [conversation] = await db
        .insert(smsConversationsTable)
        .values({
          userId: conversationUserId || "unknown",
          contactId: contact?.id || null,
          contactPhone: fromPhone,
          contactName: contact?.name || fromPhone,
          lastMessageAt: new Date(),
          unreadCount: 1,
        })
        .returning();
    } else {
      await db
        .update(smsConversationsTable)
        .set({
          lastMessageAt: new Date(),
          unreadCount: sql`${smsConversationsTable.unreadCount} + 1`,
        })
        .where(eq(smsConversationsTable.id, conversation.id));
    }

    await db.insert(smsMessagesTable).values({
      conversationId: conversation.id,
      userId: conversation.userId,
      direction: "inbound",
      body: Body,
      fromPhone,
      toPhone,
      twilioMessageSid: MessageSid || null,
      status: "received",
      isRead: false,
    });

    await recordTelephonyActivity({
      userId: conversation.userId,
      orgId: ownerOrgId,
      channel: "sms",
      direction: "inbound",
      phone: fromPhone,
      contactName: contact?.name || undefined,
      contactId: contact?.id || undefined,
      body: Body,
      twilioSid: MessageSid || undefined,
    }).catch(() => {});

    res.set("Content-Type", "text/xml");
    res.send(`<?xml version="1.0" encoding="UTF-8"?><Response></Response>`);
  } catch (err: any) {
    console.error("[sms] inbound webhook error:", err.message);
    res.status(500).send("Error");
  }
});

router.post("/sms/webhook/status", async (req: Request, res: Response) => {
  if (!validateTwilioWebhook(req)) { res.status(403).send("Invalid Twilio signature"); return; }
  try {
    const { MessageSid, MessageStatus } = req.body;
    if (!MessageSid) { res.status(400).send("Missing MessageSid"); return; }

    await db
      .update(smsMessagesTable)
      .set({ status: MessageStatus || "unknown" })
      .where(eq(smsMessagesTable.twilioMessageSid, MessageSid));

    if (MessageStatus === "delivered") {
      await db
        .update(smsCampaignRecipientsTable)
        .set({ status: "delivered", deliveredAt: new Date() })
        .where(eq(smsCampaignRecipientsTable.twilioMessageSid, MessageSid));
    } else if (MessageStatus === "failed" || MessageStatus === "undelivered") {
      await db
        .update(smsCampaignRecipientsTable)
        .set({ status: "failed", failedAt: new Date() })
        .where(eq(smsCampaignRecipientsTable.twilioMessageSid, MessageSid));
    }

    res.sendStatus(204);
  } catch (err: any) {
    console.error("[sms] status webhook error:", err.message);
    res.status(500).send("Error");
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// CONTACT CHANNEL PREFERENCES (Opt-in / Opt-out)
// ─────────────────────────────────────────────────────────────────────────────

router.get("/campaigns/contact-prefs/:contactId", async (req: Request, res: Response) => {
  const userId = await requireAuth(req, res);
  if (!userId) return;
  try {
    const [pref] = await db
      .select()
      .from(contactChannelPrefsTable)
      .where(and(eq(contactChannelPrefsTable.contactId, Number(req.params.contactId)), eq(contactChannelPrefsTable.userId, userId)));
    res.json({ pref: pref || null });
  } catch (err: any) {
    res.status(500).json({ error: "Failed to fetch preferences" });
  }
});

router.put("/campaigns/contact-prefs/:contactId", async (req: Request, res: Response) => {
  const userId = await requireAuth(req, res);
  if (!userId) return;
  const { emailOptIn, smsOptIn, phoneCallOptIn, tags } = req.body;
  const contactId = Number(req.params.contactId);
  if (!Number.isInteger(contactId) || contactId <= 0) {
    res.status(400).json({ error: "Invalid contact ID" });
    return;
  }
  if (phoneCallOptIn !== undefined && typeof phoneCallOptIn !== "boolean") {
    res.status(400).json({ error: "Phone-call permission must be true or false" });
    return;
  }
  if (emailOptIn !== undefined && typeof emailOptIn !== "boolean") {
    res.status(400).json({ error: "Email permission must be true or false" });
    return;
  }
  if (smsOptIn !== undefined && typeof smsOptIn !== "boolean") {
    res.status(400).json({ error: "SMS marketing permission must be true or false" });
    return;
  }
  try {
    const [contact] = await db
      .select({ id: contactsTable.id })
      .from(contactsTable)
      .where(and(eq(contactsTable.id, contactId), eq(contactsTable.userId, userId)));
    if (!contact) {
      res.status(404).json({ error: "Contact not found" });
      return;
    }
    const existingRows = await db
      .select()
      .from(contactChannelPrefsTable)
      .where(and(eq(contactChannelPrefsTable.contactId, contactId), eq(contactChannelPrefsTable.userId, userId)))
      .orderBy(desc(contactChannelPrefsTable.updatedAt));
    const existing = existingRows[0];

    const now = new Date();
    if (existing) {
      const updates: Partial<typeof contactChannelPrefsTable.$inferInsert> = { updatedAt: now };
      if (emailOptIn !== undefined) {
        updates.emailOptIn = emailOptIn;
        if (emailOptIn) {
          updates.emailOptedOutAt = null;
        } else if (existing.emailOptIn || !existing.emailOptedOutAt) {
          updates.emailOptedOutAt = now;
        }
      }
      if (smsOptIn !== undefined) {
        updates.smsOptIn = smsOptIn;
        if (smsOptIn) {
          updates.smsConsentedAt = now;
          updates.smsOptedOutAt = null;
        } else {
          updates.smsOptedOutAt = existing.smsOptIn ? now : existing.smsOptedOutAt ?? null;
        }
      }
      if (phoneCallOptIn !== undefined) {
        updates.phoneCallOptIn = phoneCallOptIn;
        if (phoneCallOptIn) {
          updates.phoneCallConsentedAt = now;
          updates.phoneCallOptedOutAt = null;
        } else {
          updates.phoneCallOptedOutAt = now;
        }
      }
      if (tags !== undefined) updates.tags = tags;
      const [pref] = await db
        .update(contactChannelPrefsTable)
        .set(updates)
        .where(and(
          eq(contactChannelPrefsTable.contactId, contactId),
          eq(contactChannelPrefsTable.userId, userId),
        ))
        .returning();
      res.json({ pref });
    } else {
      const [pref] = await db
        .insert(contactChannelPrefsTable)
        .values({
          contactId,
          userId,
          emailOptIn: emailOptIn ?? true,
          emailOptedOutAt: emailOptIn === false ? now : null,
          smsOptIn: smsOptIn ?? false,
          smsOptedOutAt: null,
          smsConsentedAt: smsOptIn === true ? now : null,
          phoneCallOptIn: phoneCallOptIn ?? false,
          phoneCallConsentedAt: phoneCallOptIn ? now : null,
          phoneCallOptedOutAt: phoneCallOptIn === false ? now : null,
          tags: tags || [],
        })
        .returning();
      res.json({ pref });
    }
  } catch (err: any) {
    console.error("[campaigns] contact prefs error:", err.message);
    res.status(500).json({ error: "Failed to update preferences" });
  }
});

// ─────────────────────────────────────────────────────────────────────────────
// AI GENERATE SMS/EMAIL COPY
// ─────────────────────────────────────────────────────────────────────────────

router.post("/campaigns/generate-sms", async (req: Request, res: Response) => {
  const userId = await requireAuth(req, res);
  if (!userId) return;
  const { goal, tone = "professional", context = "" } = req.body;
  if (!goal?.trim()) { res.status(400).json({ error: "Campaign goal required" }); return; }

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");

  try {
    const stream = await openai.chat.completions.create({
      model: getOpenAiTextModel(),
      max_completion_tokens: 400,
      messages: [
        {
          role: "system",
          content: `You are a direct-response SMS marketing expert. Write concise, compelling SMS messages. Always stay under 160 characters for single-segment. Tone: ${tone}.`,
        },
        {
          role: "user",
          content: `Write 3 SMS campaign message variations for this goal: ${goal}${context ? `\nContext: ${context}` : ""}\n\nLabel each Variation A, B, C. Show character count per message.`,
        },
      ],
      stream: true,
    });
    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) res.write(`data: ${JSON.stringify({ content })}\n\n`);
    }
    res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
  } catch (err) {
    console.error("[campaigns] generate-sms error:", err);
    res.write(`data: ${JSON.stringify({ error: "Failed to generate SMS copy" })}\n\n`);
  }
  res.end();
});

export default router;
