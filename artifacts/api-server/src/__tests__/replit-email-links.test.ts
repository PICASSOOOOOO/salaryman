import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import request from "supertest";
import express, { type Express } from "express";
import cookieParser from "cookie-parser";
import { and, eq, sql } from "drizzle-orm";
import { accountIdentitiesTable, db, sessionsTable, usersTable } from "@workspace/db";
import { authMiddleware } from "../middlewares/authMiddleware";

const oidcState = vi.hoisted(() => ({
  claims: null as Record<string, unknown> | null,
}));

vi.mock("openid-client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("openid-client")>();
  return {
    ...actual,
    randomState: () => "link-state",
    randomNonce: () => "link-nonce",
    randomPKCECodeVerifier: () => "link-verifier",
    calculatePKCECodeChallenge: vi.fn(async () => "link-challenge"),
    buildAuthorizationUrl: vi.fn((_config, params) => {
      const url = new URL("https://replit.com/oidc/auth");
      for (const [key, value] of Object.entries(params)) {
        if (typeof value === "string") url.searchParams.set(key, value);
      }
      return url;
    }),
    authorizationCodeGrant: vi.fn(async () => ({
      access_token: "test-access-token",
      expiresIn: () => 3600,
      claims: () => oidcState.claims,
    })),
  };
});

vi.mock("../lib/replit-auth", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/replit-auth")>();
  return {
    ...actual,
    getOidcConfig: vi.fn(async () => ({})),
    createSession: vi.fn(async () => "test-linked-session"),
  };
});

import authRouter from "../routes/auth";
import { createSession } from "../lib/replit-auth";

const TEST_USER = {
  id: `replit-email-${randomUUID()}`,
  email: `primary-${randomUUID()}@example.test`,
};
const OTHER_USER = {
  id: `replit-email-other-${randomUUID()}`,
  email: `other-${randomUUID()}@example.test`,
};
let activeUser: typeof TEST_USER | null = TEST_USER;
let activeLinkedSubject: string | null = null;

function buildApp(): Express {
  const app = express();
  app.use(express.json());
  app.use(cookieParser());
  app.use((req, _res, next) => {
    (req as any).dbUser = activeUser ?? undefined;
    (req as any).user = (req as any).dbUser;
    (req as any).linkedReplitSubject = activeLinkedSubject ?? undefined;
    (req as any).isAuthenticated = () => !!(req as any).dbUser;
    next();
  });
  app.use("/api", authRouter);
  return app;
}

const app = buildApp();

type IdentityInsert = Omit<typeof accountIdentitiesTable.$inferInsert, "providerEmailIndex">;
function indexedIdentity(value: IdentityInsert) {
  return { ...value, providerEmailIndex: value.providerEmail ?? null };
}

async function clearTestData() {
  await db.delete(accountIdentitiesTable).where(and(
    eq(accountIdentitiesTable.provider, "replit"),
    eq(accountIdentitiesTable.userId, TEST_USER.id),
  ));
  await db.delete(accountIdentitiesTable).where(and(
    eq(accountIdentitiesTable.provider, "replit"),
    eq(accountIdentitiesTable.userId, OTHER_USER.id),
  ));
  await db.delete(sessionsTable).where(eq(sessionsTable.sid, `linked-session-${TEST_USER.id}`));
}

async function beginLink(returnTo = "/profile") {
  const start = await request(app)
    .get(`/api/auth/replit/connect?returnTo=${encodeURIComponent(returnTo)}`)
    .expect(302);
  const rawCookies = start.headers["set-cookie"] as unknown;
  return {
    cookies: (Array.isArray(rawCookies) ? rawCookies : [rawCookies])
      .filter((value): value is string => typeof value === "string")
      .map((value) => value.split(";")[0]),
    location: start.headers.location as string,
  };
}

async function completeLink(
  subject: string,
  email: string,
  verified = true,
  auth = true,
) {
  const { cookies } = await beginLink();
  oidcState.claims = { sub: subject, email, email_verified: verified };
  if (!auth) activeUser = null;
  const result = await request(app)
    .get("/api/auth/replit/callback?code=test-code&state=link-state")
    .set("Cookie", cookies);
  activeUser = TEST_USER;
  return result;
}

beforeAll(async () => {
  await db.insert(usersTable).values([
    { id: TEST_USER.id, email: TEST_USER.email, emailIndex: TEST_USER.email },
    { id: OTHER_USER.id, email: OTHER_USER.email, emailIndex: OTHER_USER.email },
  ]).onConflictDoNothing();
});

beforeEach(async () => {
  activeUser = TEST_USER;
  activeLinkedSubject = null;
  oidcState.claims = null;
  vi.clearAllMocks();
  await clearTestData();
});

afterAll(async () => {
  await clearTestData();
  await db.delete(usersTable).where(eq(usersTable.id, TEST_USER.id));
  await db.delete(usersTable).where(eq(usersTable.id, OTHER_USER.id));
});

describe("Replit sign-in email linking", () => {
  it("requires a signed-in account and reports the primary email and remaining slots", async () => {
    activeUser = null;
    expect((await request(app).get("/api/auth/replit/emails")).status).toBe(401);

    activeUser = TEST_USER;
    const response = await request(app).get("/api/auth/replit/emails").expect(200);
    expect(response.body).toMatchObject({
      primaryEmail: TEST_USER.email,
      linkedEmails: [],
      maxEmails: 3,
      remainingSlots: 2,
    });
  });

  it("requires a second verified Replit identity and exposes it as one linked email", async () => {
    const email = `linked-${randomUUID()}@example.test`;
    const subject = `replit-sub-${randomUUID()}`;
    const start = await beginLink();
    expect(start.location).toContain("https://replit.com/oidc/auth");
    expect(start.location).toContain("code_challenge=link-challenge");
    expect(start.cookies).toHaveLength(5);

    oidcState.claims = { sub: subject, email, email_verified: true };
    await request(app)
      .get("/api/auth/replit/callback?code=test-code&state=link-state")
      .set("Cookie", start.cookies)
      .expect(302)
      .expect("Location", /replit_email_linked=1/);

    const status = await request(app).get("/api/auth/replit/emails").expect(200);
    expect(status.body.linkedEmails).toHaveLength(1);
    expect(status.body.linkedEmails[0].email).toBe(email);
    expect(status.body.remainingSlots).toBe(1);

    const raw = await db.execute(sql`
      SELECT provider_email, provider_email_index
      FROM account_identities WHERE provider_user_id = ${subject}
    `);
    const stored = raw.rows[0] as Record<string, unknown>;
    expect(String(stored.provider_email)).toMatch(/^app:v2:/);
    expect(String(stored.provider_email_index)).toMatch(/^[A-Za-z0-9_-]+:[a-f0-9]{64}$/);
    expect(stored.provider_email).not.toBe(email);
  });

  it("rejects unverified email claims without attaching an identity", async () => {
    const subject = `unverified-${randomUUID()}`;
    const response = await completeLink(subject, `unverified-${randomUUID()}@example.test`, false);
    expect(response.status).toBe(302);
    expect(response.headers.location).toContain("replit_email_error=email_unverified");
    const identities = await db.select().from(accountIdentitiesTable).where(and(
      eq(accountIdentitiesTable.provider, "replit"),
      eq(accountIdentitiesTable.providerUserId, subject),
    ));
    expect(identities).toHaveLength(0);
  });

  it("rejects a callback missing its one-time nonce cookie", async () => {
    const start = await beginLink();
    oidcState.claims = {
      sub: `missing-nonce-${randomUUID()}`,
      email: `missing-nonce-${randomUUID()}@example.test`,
      email_verified: true,
    };
    const response = await request(app)
      .get("/api/auth/replit/callback?code=test-code&state=link-state")
      .set("Cookie", start.cookies.filter((cookie) => !cookie.startsWith("replit_link_nonce=")))
      .expect(302);
    expect(response.headers.location).toContain("replit_email_error=state");
  });

  it("rejects a primary email already owned by another account", async () => {
    const response = await completeLink(`conflict-${randomUUID()}`, OTHER_USER.email);
    expect(response.headers.location).toContain("replit_email_error=email_in_use");
    const status = await request(app).get("/api/auth/replit/emails").expect(200);
    expect(status.body.linkedEmails).toHaveLength(0);
  });

  it("rejects an email already linked to another account without merging identities", async () => {
    const linkedEmail = `linked-elsewhere-${randomUUID()}@example.test`;
    await db.insert(accountIdentitiesTable).values(indexedIdentity({
      userId: OTHER_USER.id,
      provider: "replit",
      providerUserId: `other-sub-${randomUUID()}`,
      providerEmail: linkedEmail,
    }));
    const subject = `attempted-sub-${randomUUID()}`;
    const response = await completeLink(subject, linkedEmail);
    expect(response.headers.location).toContain("replit_email_error=email_in_use");
    const identities = await db.select().from(accountIdentitiesTable).where(and(
      eq(accountIdentitiesTable.provider, "replit"),
      eq(accountIdentitiesTable.providerUserId, subject),
    ));
    expect(identities).toHaveLength(0);
  });

  it("keeps legacy plaintext linked-email conflicts blocked during migration", async () => {
    const legacyEmail = `legacy-linked-${randomUUID()}@example.test`;
    await db.execute(sql`
      INSERT INTO account_identities (user_id, provider, provider_user_id, provider_email)
      VALUES (${OTHER_USER.id}, 'replit', ${`legacy-sub-${randomUUID()}`}, ${legacyEmail})
    `);

    const response = await completeLink(`legacy-conflict-${randomUUID()}`, legacyEmail);
    expect(response.headers.location).toContain("replit_email_error=email_in_use");
  });

  it("rejects a fourth email after the primary and two linked identities", async () => {
    const start = await beginLink();
    await db.insert(accountIdentitiesTable).values([
      indexedIdentity({
        userId: TEST_USER.id,
        provider: "replit",
        providerUserId: `linked-one-${randomUUID()}`,
        providerEmail: `one-${randomUUID()}@example.test`,
      }),
      indexedIdentity({
        userId: TEST_USER.id,
        provider: "replit",
        providerUserId: `linked-two-${randomUUID()}`,
        providerEmail: `two-${randomUUID()}@example.test`,
      }),
    ]);
    oidcState.claims = {
      sub: `fourth-${randomUUID()}`,
      email: `fourth-${randomUUID()}@example.test`,
      email_verified: true,
    };
    const response = await request(app)
      .get("/api/auth/replit/callback?code=test-code&state=link-state")
      .set("Cookie", start.cookies)
      .expect(302);
    expect(response.headers.location).toContain("replit_email_error=limit_reached");
    const status = await request(app).get("/api/auth/replit/emails").expect(200);
    expect(status.body.linkedEmails).toHaveLength(2);
    expect(status.body.remainingSlots).toBe(0);
  });

  it("rejects a Replit identity already linked to another SALARYMAN account", async () => {
    const subject = `owned-by-other-${randomUUID()}`;
    await db.insert(accountIdentitiesTable).values(indexedIdentity({
      userId: OTHER_USER.id,
      provider: "replit",
      providerUserId: subject,
      providerEmail: `other-linked-${randomUUID()}@example.test`,
    }));
    const response = await completeLink(subject, `new-email-${randomUUID()}@example.test`);
    expect(response.headers.location).toContain("replit_email_error=identity_in_use");
    const [identity] = await db.select().from(accountIdentitiesTable).where(and(
      eq(accountIdentitiesTable.provider, "replit"),
      eq(accountIdentitiesTable.providerUserId, subject),
    ));
    expect(identity.userId).toBe(OTHER_USER.id);
  });

  it("rejects another account's primary Replit identity even if its email changed", async () => {
    const response = await completeLink(OTHER_USER.id, `changed-${randomUUID()}@example.test`);
    expect(response.headers.location).toContain("replit_email_error=identity_in_use");
    const identities = await db.select().from(accountIdentitiesTable).where(and(
      eq(accountIdentitiesTable.provider, "replit"),
      eq(accountIdentitiesTable.providerUserId, OTHER_USER.id),
    ));
    expect(identities).toHaveLength(0);
  });

  it("routes a linked identity back to the original account and marks its sessions", async () => {
    const subject = `same-account-${randomUUID()}`;
    await db.insert(accountIdentitiesTable).values(indexedIdentity({
      userId: TEST_USER.id,
      provider: "replit",
      providerUserId: subject,
      providerEmail: `same-account-${randomUUID()}@example.test`,
    }));
    oidcState.claims = {
      sub: subject,
      email: `same-account-${randomUUID()}@example.test`,
      email_verified: true,
      exp: 1_900_000_000,
    };
    await request(app)
      .get("/api/callback?code=test-code&state=normal-state")
      .set("Cookie", ["code_verifier=normal-verifier", "nonce=normal-nonce", "state=normal-state"])
      .expect(302);
    const [session] = vi.mocked(createSession).mock.calls.at(-1) ?? [];
    expect(session?.user.id).toBe(TEST_USER.id);
    expect(session?.linkedReplitSubject).toBe(subject);
    expect(session?.user.email).toBe(TEST_USER.email);
    const [identity] = await db.select().from(accountIdentitiesTable).where(and(
      eq(accountIdentitiesTable.provider, "replit"),
      eq(accountIdentitiesTable.providerUserId, subject),
    ));
    expect(identity.providerEmail).toBe(oidcState.claims?.email);
  });

  it("does not use an unverified email claim to merge a new Replit identity", async () => {
    const subject = `unverified-primary-${randomUUID()}`;
    oidcState.claims = {
      sub: subject,
      email: OTHER_USER.email,
      email_verified: false,
      exp: 1_900_000_000,
    };
    await request(app)
      .get("/api/callback?code=test-code&state=normal-state")
      .set("Cookie", ["code_verifier=normal-verifier", "nonce=normal-nonce", "state=normal-state"])
      .expect(302);

    const [createdUser] = await db.select().from(usersTable).where(eq(usersTable.id, subject));
    expect(createdUser.email).toBeNull();
    const [session] = vi.mocked(createSession).mock.calls.at(-1) ?? [];
    expect(session?.user.id).toBe(subject);
    expect(session?.user.email).toBeNull();
    await db.delete(usersTable).where(eq(usersTable.id, subject));
  });

  it("encrypts new primary emails and resolves later sign-ins through the blind index", async () => {
    const subject = `encrypted-primary-${randomUUID()}`;
    const linkedSubject = `encrypted-primary-link-${randomUUID()}`;
    const email = `encrypted-primary-${randomUUID()}@example.test`;
    oidcState.claims = { sub: subject, email, email_verified: true, exp: 1_900_000_000 };

    await request(app)
      .get("/api/callback?code=test-code&state=normal-state")
      .set("Cookie", ["code_verifier=normal-verifier", "nonce=normal-nonce", "state=normal-state"])
      .expect(302);
    let [session] = vi.mocked(createSession).mock.calls.at(-1) ?? [];
    expect(session?.user.id).toBe(subject);
    expect(session?.user.email).toBe(email);

    const raw = await db.execute(sql`
      SELECT email, email_index FROM users WHERE id = ${subject}
    `);
    const stored = raw.rows[0] as Record<string, unknown>;
    expect(String(stored.email)).toMatch(/^app:v2:/);
    expect(String(stored.email_index)).toMatch(/^[A-Za-z0-9_-]+:[a-f0-9]{64}$/);
    expect(stored.email).not.toBe(email);

    oidcState.claims = { sub: linkedSubject, email, email_verified: true, exp: 1_900_000_000 };
    await request(app)
      .get("/api/callback?code=test-code&state=normal-state")
      .set("Cookie", ["code_verifier=normal-verifier", "nonce=normal-nonce", "state=normal-state"])
      .expect(302);
    [session] = vi.mocked(createSession).mock.calls.at(-1) ?? [];
    expect(session?.user.id).toBe(subject);

    await db.delete(usersTable).where(eq(usersTable.id, subject));
  });

  it("converts a legacy plaintext primary email when its owner signs in", async () => {
    const legacyUserId = `legacy-email-${randomUUID()}`;
    const email = `legacy-primary-${randomUUID()}@example.test`;
    await db.execute(sql`
      INSERT INTO users (id, email) VALUES (${legacyUserId}, ${email})
    `);
    const subject = `legacy-email-signin-${randomUUID()}`;
    oidcState.claims = { sub: subject, email, email_verified: true, exp: 1_900_000_000 };

    await request(app)
      .get("/api/callback?code=test-code&state=normal-state")
      .set("Cookie", ["code_verifier=normal-verifier", "nonce=normal-nonce", "state=normal-state"])
      .expect(302);

    const raw = await db.execute(sql`
      SELECT email, email_index FROM users WHERE id = ${legacyUserId}
    `);
    const stored = raw.rows[0] as Record<string, unknown>;
    expect(String(stored.email)).toMatch(/^app:v2:/);
    expect(String(stored.email_index)).toMatch(/^[A-Za-z0-9_-]+:[a-f0-9]{64}$/);
    await db.delete(usersTable).where(eq(usersTable.id, legacyUserId));
  });

  it("only removes a linked sign-in belonging to the current account", async () => {
    const [ownLink] = await db.insert(accountIdentitiesTable).values(indexedIdentity({
      userId: TEST_USER.id,
      provider: "replit",
      providerUserId: `own-${randomUUID()}`,
      providerEmail: `own-${randomUUID()}@example.test`,
    })).returning({ id: accountIdentitiesTable.id });
    const [otherLink] = await db.insert(accountIdentitiesTable).values(indexedIdentity({
      userId: OTHER_USER.id,
      provider: "replit",
      providerUserId: `other-${randomUUID()}`,
      providerEmail: `other-${randomUUID()}@example.test`,
    })).returning({ id: accountIdentitiesTable.id });

    await request(app).delete(`/api/auth/replit/emails/${otherLink.id}`).expect(404);
    await request(app).delete(`/api/auth/replit/emails/${ownLink.id}`).expect(200);
    const status = await request(app).get("/api/auth/replit/emails").expect(200);
    expect(status.body.linkedEmails).toHaveLength(0);
  });

  it("ends the current app session when its linked identity is removed", async () => {
    const subject = `current-session-${randomUUID()}`;
    const sessionId = `linked-session-${TEST_USER.id}`;
    const [link] = await db.insert(accountIdentitiesTable).values(indexedIdentity({
      userId: TEST_USER.id,
      provider: "replit",
      providerUserId: subject,
      providerEmail: `current-session-${randomUUID()}@example.test`,
    })).returning({ id: accountIdentitiesTable.id });
    await db.insert(sessionsTable).values({
      sid: sessionId,
      sess: { user: { id: TEST_USER.id, email: TEST_USER.email }, access_token: "test" },
      expire: new Date(Date.now() + 60 * 60 * 1000),
    });
    activeLinkedSubject = subject;

    const response = await request(app)
      .delete(`/api/auth/replit/emails/${link.id}`)
      .set("Cookie", `sid=${sessionId}`)
      .expect(200);
    expect(response.body).toEqual({ success: true, sessionEnded: true });
    expect(await db.select().from(sessionsTable).where(eq(sessionsTable.sid, sessionId))).toHaveLength(0);
  });

  it("expires existing SALARYMAN sessions when their linked Replit sign-in is removed", async () => {
    const subject = `revoked-${randomUUID()}`;
    const sessionId = `linked-session-${TEST_USER.id}`;
    await db.insert(accountIdentitiesTable).values(indexedIdentity({
      userId: TEST_USER.id,
      provider: "replit",
      providerUserId: subject,
      providerEmail: `revoked-${randomUUID()}@example.test`,
    }));
    await db.insert(sessionsTable).values({
      sid: sessionId,
      sess: {
        user: { id: TEST_USER.id, email: TEST_USER.email },
        access_token: "test",
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        linkedReplitSubject: subject,
      },
      expire: new Date(Date.now() + 60 * 60 * 1000),
    });
    const protectedApp = express();
    protectedApp.use(cookieParser());
    protectedApp.use(authMiddleware);
    protectedApp.get("/protected", (req, res) => {
      res.sendStatus(req.isAuthenticated() ? 200 : 401);
    });

    await request(protectedApp)
      .get("/protected")
      .set("Cookie", `sid=${sessionId}`)
      .expect(200);

    await db.delete(accountIdentitiesTable).where(and(
      eq(accountIdentitiesTable.provider, "replit"),
      eq(accountIdentitiesTable.providerUserId, subject),
    ));
    await request(protectedApp)
      .get("/protected")
      .set("Cookie", `sid=${sessionId}`)
      .expect(401);
  });
});
