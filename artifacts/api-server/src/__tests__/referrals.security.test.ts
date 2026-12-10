import express from "express";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { eq, inArray, sql } from "drizzle-orm";
import { db, referralInvitesTable, usersTable, bankAccountsTable, bankTransactionsTable, notificationsTable } from "@workspace/db";
import { randomBytes } from "node:crypto";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const { screenEmailMock, sendEmailMock } = vi.hoisted(() => ({
  screenEmailMock: vi.fn(),
  sendEmailMock: vi.fn(),
}));

vi.mock("../lib/email-security", () => ({ screenEmail: screenEmailMock }));
vi.mock("../lib/resend", () => ({
  getUncachableResendClient: vi.fn(async () => ({
    client: { emails: { send: sendEmailMock } },
    fromEmail: "SALARYMAN <invites@example.test>",
  })),
}));

import referralsRouter from "../routes/referrals";

const auth: { userId: string | null; email: string | null } = { userId: null, email: null };
const userIds: string[] = [];
const app = express();
app.use(express.json());
app.use((req: any, _res, next) => {
  req.isAuthenticated = () => Boolean(auth.userId);
  if (auth.userId) req.user = { id: auth.userId, email: auth.email, firstName: "Test Inviter" };
  next();
});
app.use("/api", referralsRouter);

async function createUser(label: string) {
  const [user] = await db.insert(usersTable).values({
    email: `referral-security-${label}-${randomUUID()}@example.test`,
  }).returning({ id: usersTable.id, email: usersTable.email });
  userIds.push(user.id);
  return user;
}

beforeEach(() => {
  auth.userId = null;
  auth.email = null;
  screenEmailMock.mockReset().mockResolvedValue({ allowed: true });
  sendEmailMock.mockReset().mockResolvedValue({ data: { id: "test-email-id" }, error: null });
});

afterAll(async () => {
  auth.userId = null;
  if (userIds.length) {
    await db.delete(notificationsTable).where(inArray(notificationsTable.userId, userIds));
    await db.delete(bankTransactionsTable).where(inArray(bankTransactionsTable.userId, userIds));
    await db.delete(bankAccountsTable).where(inArray(bankAccountsTable.userId, userIds));
    await db.delete(referralInvitesTable).where(inArray(referralInvitesTable.inviterUserId, userIds));
    await db.delete(usersTable).where(inArray(usersTable.id, userIds));
  }
});

describe("referral invite storage", () => {
  it("encrypts new recipient details and stores only a token digest", async () => {
    const inviter = await createUser("sender");
    auth.userId = inviter.id;
    auth.email = inviter.email;

    const sent = await request(app).post("/api/referrals/send").send({
      channel: "email",
      recipient: "Friend@Example.Test",
      note: "A private invitation note",
    });

    expect(sent.status).toBe(200);
    expect(sent.body.invite.token).toBeUndefined();
    expect(sent.body.invite.tokenHash).toBeUndefined();
    const token = sent.body.inviteUrl.match(/[?&]ref=([a-f0-9]{64})/i)?.[1];
    expect(token).toBeTruthy();
    const inviteId = sent.body.invite.id as number;

    const raw = await db.execute(sql`
      SELECT target_email, target_email_index, token, token_hash, note
      FROM referral_invites WHERE id = ${inviteId}
    `);
    const stored = raw.rows[0] as Record<string, unknown>;
    expect(String(stored.target_email)).toMatch(/^app:v2:/);
    expect(String(stored.target_email_index)).toMatch(/^[A-Za-z0-9_-]+:[a-f0-9]{64}$/);
    expect(stored.token).toBeNull();
    expect(stored.token_hash).toMatch(/^[a-f0-9]{64}$/);
    expect(stored.token_hash).not.toBe(token);
    expect(String(stored.note)).toMatch(/^app:v2:/);

    const acceptedUser = await createUser("accepted");
    auth.userId = acceptedUser.id;
    auth.email = acceptedUser.email;
    const accepted = await request(app).post("/api/referrals/accept").send({ token });
    expect(accepted.status).toBe(200);
    expect(accepted.body.ok).toBe(true);
    const [invite] = await db.select().from(referralInvitesTable).where(eq(referralInvitesTable.id, inviteId));
    expect(invite.status).toBe("accepted");
    expect(invite.token).toBeNull();
    expect(invite.tokenHash).toBe(stored.token_hash);
  });

  it("dedupes legacy plaintext recipients and upgrades legacy bearer tokens on acceptance", async () => {
    const inviter = await createUser("legacy-sender");
    const acceptedUser = await createUser("legacy-accepted");
    const legacyToken = randomBytes(32).toString("hex");
    const inserted = await db.execute(sql`
      INSERT INTO referral_invites (inviter_user_id, channel, target_email, token, note, status)
      VALUES (${inviter.id}, 'email', 'legacy@example.test', ${legacyToken}, 'legacy note', 'sent')
      RETURNING id
    `);
    const inviteId = Number((inserted.rows[0] as { id: number }).id);
    auth.userId = inviter.id;
    auth.email = inviter.email;

    const duplicate = await request(app).post("/api/referrals/send").send({
      channel: "email",
      recipient: "LEGACY@example.test",
    });
    expect(duplicate.status).toBe(409);
    expect(sendEmailMock).not.toHaveBeenCalled();

    auth.userId = acceptedUser.id;
    auth.email = acceptedUser.email;
    const accepted = await request(app).post("/api/referrals/accept").send({ token: legacyToken });
    expect(accepted.status).toBe(200);
    const raw = await db.execute(sql`
      SELECT token, token_hash, target_email, target_email_index
      FROM referral_invites WHERE id = ${inviteId}
    `);
    const upgraded = raw.rows[0] as Record<string, unknown>;
    expect(upgraded.token).toBeNull();
    expect(upgraded.token_hash).toBeTruthy();
    expect(upgraded.target_email).toBe("legacy@example.test");
    expect(upgraded.target_email_index).toBeNull();
  });
});
