import express, { type Express } from "express";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  botConversationLogsTable,
  botMemoryTable,
  botPlatformConnectionsTable,
  botsTable,
  db,
  orgMembersTable,
  orgPermissionsTable,
  organizationsTable,
  userFeaturesTable,
  usersTable,
} from "@workspace/db";
import botsRouter from "../routes/bots";

let app: Express;
const auth = { user: { id: "", email: "" } };
const createdUserIds: string[] = [];
const createdOrgIds: number[] = [];
const createdBotIds: number[] = [];

beforeAll(() => {
  app = express();
  app.use(express.json());
  app.use((req, _res, next) => {
    Object.defineProperty(req, "isAuthenticated", { configurable: true, value: () => true });
    Object.defineProperty(req, "user", { configurable: true, value: auth.user });
    next();
  });
  app.use("/api", botsRouter);
});

beforeEach(() => {
  auth.user = { id: "", email: "" };
});

afterAll(async () => {
  if (createdBotIds.length) {
    await db.delete(botConversationLogsTable).where(eq(botConversationLogsTable.botId, createdBotIds[0]));
    await db.delete(botMemoryTable).where(eq(botMemoryTable.botId, createdBotIds[0]));
    await db.delete(botPlatformConnectionsTable).where(eq(botPlatformConnectionsTable.botId, createdBotIds[0]));
    await db.delete(botsTable).where(eq(botsTable.id, createdBotIds[0]));
  }
  if (createdOrgIds.length) {
    await db.delete(organizationsTable).where(eq(organizationsTable.id, createdOrgIds[0]));
  }
  if (createdUserIds.length) {
    await db.delete(userFeaturesTable).where(eq(userFeaturesTable.userId, createdUserIds[0]));
    await db.delete(userFeaturesTable).where(eq(userFeaturesTable.userId, createdUserIds[1]));
    await db.delete(orgMembersTable).where(eq(orgMembersTable.userId, createdUserIds[0]));
    await db.delete(orgMembersTable).where(eq(orgMembersTable.userId, createdUserIds[1]));
    await db.delete(usersTable).where(eq(usersTable.id, createdUserIds[0]));
    await db.delete(usersTable).where(eq(usersTable.id, createdUserIds[1]));
  }
});

async function createUserRecord(label: string) {
  const id = `bots-privacy-${label}-${randomUUID()}`;
  const email = `${id}@example.test`;
  const [user] = await db.insert(usersTable).values({ id, email }).returning();
  createdUserIds.push(user.id);
  await db.insert(userFeaturesTable).values({
    userId: user.id,
    featureKey: "claw_bot",
    grantedBy: "test",
    stripeSubscriptionId: `sub_${id}`,
  });
  return { id: user.id, email: user.email! };
}

describe("organization Pixel Agent privacy boundaries", () => {
  it("keeps owner data private and restricts shared bot OAuth linking to managers", async () => {
    const owner = await createUserRecord("owner");
    const member = await createUserRecord("member");
    const [org] = await db.insert(organizationsTable).values({
      name: `Bots privacy ${owner.id}`,
      ownerUserId: owner.id,
    }).returning({ id: organizationsTable.id });
    createdOrgIds.push(org.id);
    await db.insert(orgMembersTable).values([
      { orgId: org.id, userId: owner.id, role: "owner", status: "active" },
      { orgId: org.id, userId: member.id, role: "manager", status: "active" },
    ]);
    await db.insert(orgPermissionsTable).values({
      orgId: org.id,
      permissionKey: "crm.view",
      minRole: "owner",
    });
    const [bot] = await db.insert(botsTable).values({
      ownerId: owner.id,
      orgId: org.id,
      name: "Shared test agent",
      status: "active",
    }).returning();
    createdBotIds.push(bot.id);
    await db.insert(botMemoryTable).values({
      botId: bot.id,
      key: "private_note",
      value: "Owner-only information",
    });
    await db.insert(botPlatformConnectionsTable).values({
      botId: bot.id,
      platform: "telegram",
      credentials: "encrypted-credential",
      webhookSecret: "private-webhook-secret",
      webhookUrl: "https://example.test/hook?secret=private",
      status: "connected",
    });
    await db.insert(botConversationLogsTable).values({
      botId: bot.id,
      platform: "telegram",
      externalUserId: "customer-1",
      role: "user",
      content: "A customer message",
    });

    auth.user = member;
    const memberBot = await request(app).get(`/api/bots/${bot.id}`);
    expect(memberBot.status).toBe(200);
    expect(memberBot.body.bot.memories).toEqual([]);
    expect(memberBot.body.bot.connections[0]).not.toHaveProperty("webhookSecret");
    expect(memberBot.body.bot.connections[0]).not.toHaveProperty("webhookUrl");
    expect(memberBot.body.bot.connections[0]).not.toHaveProperty("credentials");
    expect((await request(app).get(`/api/bots/${bot.id}/memory`)).status).toBe(403);
    expect((await request(app).get(`/api/bots/${bot.id}/logs`)).status).toBe(403);

    auth.user = owner;
    const ownerBot = await request(app).get(`/api/bots/${bot.id}`);
    expect(ownerBot.status).toBe(200);
    expect(ownerBot.body.bot.memories).toHaveLength(1);
    expect(ownerBot.body.bot.connections[0].webhookSecret).toBe("••••••••");
    expect((await request(app).get(`/api/bots/${bot.id}/memory`)).status).toBe(200);
    expect((await request(app).get(`/api/bots/${bot.id}/logs`)).status).toBe(200);

    const previousGoogleClientId = process.env.GMAIL_OAUTH_CLIENT_ID;
    const previousLinkedInClientId = process.env.LINKEDIN_OAUTH_CLIENT_ID;
    const previousStateSecret = process.env.BOT_OAUTH_STATE_SECRET;
    const originalFetch = globalThis.fetch;
    try {
      process.env.GMAIL_OAUTH_CLIENT_ID = "test-google-client-id";
      process.env.LINKEDIN_OAUTH_CLIENT_ID = "test-linkedin-client-id";
      process.env.BOT_OAUTH_STATE_SECRET = "test-bot-oauth-state-secret";

      auth.user = member;
      const gmailStart = await request(app).get(`/api/bots/oauth/gmail/url?botId=${bot.id}`);
      const linkedinStart = await request(app).get(`/api/bots/oauth/linkedin/url?botId=${bot.id}`);
      expect(gmailStart.status).toBe(200);
      expect(linkedinStart.status).toBe(200);
      const gmailState = new URL(gmailStart.body.url).searchParams.get("state");
      const linkedinState = new URL(linkedinStart.body.url).searchParams.get("state");
      expect(gmailState).toBeTruthy();
      expect(linkedinState).toBeTruthy();

      await db.update(orgMembersTable).set({ role: "specialist" }).where(and(
        eq(orgMembersTable.orgId, org.id),
        eq(orgMembersTable.userId, member.id),
      ));

      const directConnect = await request(app).post(`/api/bots/${bot.id}/connect`).send({
        platform: "telegram",
        credentials: "test-credential",
      });
      expect((await request(app).get(`/api/bots/oauth/gmail/url?botId=${bot.id}`)).status).toBe(403);
      expect((await request(app).get(`/api/bots/oauth/linkedin/url?botId=${bot.id}`)).status).toBe(403);
      expect(directConnect.status).toBe(403);

      const fetchMock = vi.fn();
      vi.stubGlobal("fetch", fetchMock);
      const gmailCallback = await request(app).get(
        `/api/bots/oauth/gmail/callback?code=single-use-code&state=${encodeURIComponent(gmailState!)}`,
      );
      const linkedinCallback = await request(app).get(
        `/api/bots/oauth/linkedin/callback?code=single-use-code&state=${encodeURIComponent(linkedinState!)}`,
      );
      expect(gmailCallback.status).toBe(403);
      expect(linkedinCallback.status).toBe(403);
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      vi.stubGlobal("fetch", originalFetch);
      if (previousGoogleClientId === undefined) delete process.env.GMAIL_OAUTH_CLIENT_ID;
      else process.env.GMAIL_OAUTH_CLIENT_ID = previousGoogleClientId;
      if (previousLinkedInClientId === undefined) delete process.env.LINKEDIN_OAUTH_CLIENT_ID;
      else process.env.LINKEDIN_OAUTH_CLIENT_ID = previousLinkedInClientId;
      if (previousStateSecret === undefined) delete process.env.BOT_OAUTH_STATE_SECRET;
      else process.env.BOT_OAUTH_STATE_SECRET = previousStateSecret;
    }
  });
});
