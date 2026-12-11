import crypto from "crypto";
import { Router, type IRouter, type Request, type Response } from "express";
import * as oidc from "openid-client";
import { and, eq, isNotNull, sql } from "drizzle-orm";
import { db, accountIdentitiesTable, usersTable } from "@workspace/db";
import { getConfiguredPublicBaseUrl, getPublicBaseUrl } from "../lib/public-base-url";
import {
  clearSession,
  createSession,
  getOidcConfig,
  getSessionId,
  ISSUER_URL,
  SESSION_COOKIE,
  SESSION_TTL,
  type SessionData,
} from "../lib/replit-auth";
import {
  getClerkAuthConfig,
  isClerkAuthConfigured,
  resolveAuthProvider,
  upsertClerkUser,
  verifyClerkSessionToken,
} from "../lib/clerk-auth";
import {
  addUserToGuild,
  buildDiscordAuthUrl,
  discordConfigured,
  exchangeDiscordCode,
  fetchDiscordProfile,
  guildJoinConfigured,
} from "../lib/discord-auth";
import {
  buildGithubAuthUrl,
  exchangeGithubCode,
  fetchGithubProfile,
  githubConfigured,
  resolveGithubCreds,
} from "../lib/github-auth";
import { linkedEmailLookupCondition, normalizeUserEmail, userEmailLookupCondition } from "../lib/user-email-index";

const router: IRouter = Router();
const OAUTH_COOKIE_TTL = 10 * 60 * 1000;
const OIDC_COOKIE_TTL = 10 * 60 * 1000;
const REPLIT_IDENTITY_PROVIDER = "replit";
const MAX_REPLIT_SIGN_IN_EMAILS = 3;

function getVisibleHost(req: Request): string {
  const forwardedHost = ((req.headers["x-forwarded-host"] as string) || "").split(",")[0].trim();
  return forwardedHost || (req.headers.host || "").split(",")[0].trim();
}

function isLoopbackHost(host: string): boolean {
  return /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])(?::\d+)?$/i.test(host);
}

function getOrigin(req: Request): string {
  // The local preview proxy presents the API with a loopback forwarded host
  return getPublicBaseUrl(req);
}

function getSafeReturnTo(value: unknown): string {
  return safeLocalReturnTo(value, "/pablo");
}

function setOAuthCookie(res: Response, name: string, value: string): void {
  res.cookie(name, value, {
    httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: OAUTH_COOKIE_TTL,
  });
}

function oauthState(): string {
  return crypto.randomBytes(32).toString("base64url");
}

function setSessionCookie(res: Response, sid: string): void {
  res.cookie(SESSION_COOKIE, sid, {
    httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: SESSION_TTL,
  });
}

function setOidcCookie(res: Response, name: string, value: string): void {
  res.cookie(name, value, {
    httpOnly: true, secure: true, sameSite: "lax", path: "/", maxAge: OIDC_COOKIE_TTL,
  });
}

function getSafeOidcReturnTo(value: unknown): string {
  return safeLocalReturnTo(value, "/");
}

function safeLocalReturnTo(value: unknown, fallback: string): string {
  if (typeof value !== "string" || !value.startsWith("/")) return fallback;
  const base = new URL("https://salaryman.invalid");
  try {
    const target = new URL(value, base);
    return target.origin === base.origin
      ? `${target.pathname}${target.search}${target.hash}`
      : fallback;
  } catch {
    return fallback;
  }
}

async function upsertReplitUser(claims: Record<string, unknown>) {
  const id = typeof claims.sub === "string" ? claims.sub : "";
  const email = claims.email_verified === true && typeof claims.email === "string"
    ? claims.email.trim().toLowerCase()
    : null;
  if (!id) throw new Error("Replit Auth did not provide a subject");

  return db.transaction(async (tx) => {
    if (email) await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${email}))`);
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${"replit-subject:" + id}))`);

    let [user] = await tx.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
    if (!user) {
      const [linkedIdentity] = await tx.select().from(accountIdentitiesTable).where(and(
        eq(accountIdentitiesTable.provider, REPLIT_IDENTITY_PROVIDER),
        eq(accountIdentitiesTable.providerUserId, id),
      )).limit(1);
      if (linkedIdentity) {
        const [linkedUser] = await tx.select().from(usersTable)
          .where(eq(usersTable.id, linkedIdentity.userId)).limit(1);
        if (!linkedUser) throw new Error("Linked Replit account is no longer available");
        if (email && claims.email_verified === true && email !== linkedIdentity.providerEmail) {
          const [primaryOwner] = await tx.select({ id: usersTable.id }).from(usersTable)
            .where(userEmailLookupCondition(email))
            .limit(1);
          const [otherLinkedEmail] = await tx.select({ id: accountIdentitiesTable.id })
            .from(accountIdentitiesTable)
            .where(and(
              linkedEmailLookupCondition(email),
              sql`${accountIdentitiesTable.id} <> ${linkedIdentity.id}`,
            ))
            .limit(1);
          if (!primaryOwner && !otherLinkedEmail) {
            await tx.update(accountIdentitiesTable)
              .set({ providerEmail: email, providerEmailIndex: email, updatedAt: new Date() })
              .where(eq(accountIdentitiesTable.id, linkedIdentity.id));
          }
        }
        return { user: linkedUser, isNew: false, linkedIdentity: true };
      }
    }

    if (!user && email) {
      const [linkedEmail] = await tx.select({ userId: accountIdentitiesTable.userId })
        .from(accountIdentitiesTable)
        .where(linkedEmailLookupCondition(email))
        .limit(1);
      if (linkedEmail) {
        throw new Error("This sign-in email is linked to another SALARYMAN account");
      }
      [user] = await tx.select().from(usersTable)
        .where(userEmailLookupCondition(email))
        .limit(1);
    }

    const profileEmail = normalizeUserEmail(email ?? user?.email ?? "") || null;
    const profile = {
      email: profileEmail,
      emailIndex: profileEmail,
      firstName: typeof claims.first_name === "string" ? claims.first_name : null,
      lastName: typeof claims.last_name === "string" ? claims.last_name : null,
      profileImageUrl: typeof claims.profile_image_url === "string"
        ? claims.profile_image_url
        : typeof claims.picture === "string" ? claims.picture : null,
      updatedAt: new Date(),
    };

    if (user) {
      if (email) {
        const [otherPrimary] = await tx.select({ id: usersTable.id }).from(usersTable)
          .where(and(
            userEmailLookupCondition(email),
            sql`${usersTable.id} <> ${user.id}`,
          ))
          .limit(1);
        const [alreadyLinked] = await tx.select({ userId: accountIdentitiesTable.userId })
          .from(accountIdentitiesTable)
          .where(linkedEmailLookupCondition(email))
          .limit(1);
        if (otherPrimary || alreadyLinked) {
          throw new Error("This sign-in email is already attached to another SALARYMAN account");
        }
      }
      [user] = await tx.update(usersTable).set(profile).where(eq(usersTable.id, user.id)).returning();
      return { user, isNew: false, linkedIdentity: false };
    }

    [user] = await tx.insert(usersTable).values({ id, ...profile }).onConflictDoNothing().returning();
    if (!user) {
      [user] = await tx.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
    }
    if (!user) throw new Error("Unable to create local user record");
    return { user, isNew: true, linkedIdentity: false };
  });
}

router.get("/auth/config", (_req, res) => {
  try {
    const provider = resolveAuthProvider();
    if (provider === "clerk" && isClerkAuthConfigured()) {
      const { publishableKey } = getClerkAuthConfig();
      res.json({ provider: "clerk", clerkPublishableKey: publishableKey });
      return;
    }
    res.json({ provider });
  } catch {
    res.json({ provider: "replit" });
  }
});

router.get("/auth/user", (req, res) => {
  res.json({
    user: req.isAuthenticated()
      ? {
          id: req.user.id,
          email: req.user.email,
          firstName: req.user.firstName,
          lastName: req.user.lastName,
          profileImageUrl: req.user.profileImageUrl,
          username: req.user.username,
        }
      : null,
  });
});

router.post("/auth/clerk/exchange", async (req: Request, res: Response) => {
  if (resolveAuthProvider() !== "clerk" || !isClerkAuthConfigured()) {
    res.status(404).json({ error: "External Clerk auth is not enabled on this deployment." });
    return;
  }

  const authHeader = req.headers.authorization ?? "";
  const bearerToken = authHeader.startsWith("Bearer ") ? authHeader.slice(7).trim() : "";
  const bodyToken = typeof req.body?.token === "string" ? req.body.token.trim() : "";
  const token = bodyToken || bearerToken;
  if (!token) {
    res.status(400).json({ error: "Missing Clerk session token." });
    return;
  }

  try {
    const profile = await verifyClerkSessionToken(token);
    const { user } = await upsertClerkUser(profile);
    const sessionData: SessionData = {
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        profileImageUrl: user.profileImageUrl,
        username: user.username,
      },
      access_token: "clerk-session",
    };
    const sid = await createSession(sessionData);
    setSessionCookie(res, sid);
    res.json({
      ok: true,
      user: sessionData.user,
      returnTo: getSafeOidcReturnTo(req.body?.returnTo),
    });
  } catch (error) {
    console.warn(
      "[Clerk Auth] Token exchange failed:",
      error instanceof Error ? error.message : String(error),
    );
    res.status(401).json({ error: "Unable to verify Clerk sign-in." });
  }
});

router.get("/login", async (req: Request, res: Response) => {
  try {
    const returnTo = getSafeOidcReturnTo(req.query.returnTo);
    if (resolveAuthProvider() === "clerk") {
      res.redirect(`/sign-in?returnTo=${encodeURIComponent(returnTo)}`);
      return;
    }

    // The local preview proxy can serve the iframe from loopback while the
    // browser-reachable OIDC callback is the public *.replit.dev host. Start
    // the flow on that public host so the PKCE cookies and callback share a
    // cookie origin. Without this hop, the callback cannot see state and
    // repeatedly sends the user back to login.
    const configuredPublicOrigin = getConfiguredPublicBaseUrl();
    if (isLoopbackHost(getVisibleHost(req)) && configuredPublicOrigin) {
      const publicLogin = new URL("/api/login", configuredPublicOrigin);
      publicLogin.searchParams.set("returnTo", returnTo);
      res.redirect(publicLogin.href);
      return;
    }
    const config = await getOidcConfig();
    const callbackUrl = `${getOrigin(req)}/api/callback`;
    const state = oidc.randomState();
    const nonce = oidc.randomNonce();
    const codeVerifier = oidc.randomPKCECodeVerifier();
    const codeChallenge = await oidc.calculatePKCECodeChallenge(codeVerifier);
    const redirectTo = oidc.buildAuthorizationUrl(config, {
      redirect_uri: callbackUrl,
      scope: "openid email profile offline_access",
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      prompt: "login consent",
      state,
      nonce,
    });
    setOidcCookie(res, "code_verifier", codeVerifier);
    setOidcCookie(res, "nonce", nonce);
    setOidcCookie(res, "state", state);
    setOidcCookie(res, "return_to", getSafeOidcReturnTo(req.query.returnTo));
    res.redirect(redirectTo.href);
  } catch {
    res.status(503).send("Authentication is temporarily unavailable.");
  }
});

router.get("/callback", async (req: Request, res: Response) => {
  const config = await getOidcConfig();
  const callbackUrl = `${getOrigin(req)}/api/callback`;
  const codeVerifier = req.cookies?.code_verifier;
  const nonce = req.cookies?.nonce;
  const expectedState = req.cookies?.state;
  if (!codeVerifier || !expectedState) {
    res.redirect("/api/login");
    return;
  }

  const currentUrl = new URL(`${callbackUrl}?${new URL(req.url, callbackUrl).searchParams}`);
  let tokens: oidc.TokenEndpointResponse & oidc.TokenEndpointResponseHelpers;
  try {
    tokens = await oidc.authorizationCodeGrant(config, currentUrl, {
      pkceCodeVerifier: codeVerifier,
      expectedNonce: nonce,
      expectedState,
      idTokenExpected: true,
    });
  } catch {
    res.redirect("/api/login");
    return;
  }

  const claims = tokens.claims();
  if (!claims) {
    res.redirect("/api/login");
    return;
  }

  const returnTo = getSafeOidcReturnTo(req.cookies?.return_to);
  for (const name of ["code_verifier", "nonce", "state", "return_to"]) {
    res.clearCookie(name, { path: "/" });
  }

  const { user, isNew, linkedIdentity } = await upsertReplitUser(claims as unknown as Record<string, unknown>);
  const now = Math.floor(Date.now() / 1000);
  const sessionData: SessionData = {
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      profileImageUrl: user.profileImageUrl,
      username: user.username,
    },
    access_token: tokens.access_token,
    refresh_token: tokens.refresh_token,
    expires_at: tokens.expiresIn() ? now + tokens.expiresIn()! : claims.exp,
    ...(linkedIdentity && typeof claims.sub === "string" ? { linkedReplitSubject: claims.sub } : {}),
  };
  const sid = await createSession(sessionData);
  setSessionCookie(res, sid);
  res.redirect(returnTo);
});

router.get("/logout", async (req: Request, res: Response) => {
  const returnTo = getSafeOidcReturnTo(req.query.returnTo);
  await clearSession(res, getSessionId(req));
  if (resolveAuthProvider() === "clerk") {
    res.redirect(`/sign-out?returnTo=${encodeURIComponent(returnTo)}`);
    return;
  }
  try {
    const config = await getOidcConfig();
    const postLogoutRedirectUrl = new URL(returnTo, `${getOrigin(req)}/`).href;
    const endSessionUrl = oidc.buildEndSessionUrl(config, {
      client_id: process.env.REPL_ID!,
      post_logout_redirect_uri: postLogoutRedirectUrl,
    });
    res.redirect(endSessionUrl.href);
  } catch {
    res.redirect(returnTo);
  }
});

function currentUser(req: Request): string | undefined {
  return req.dbUser?.id;
}

function requireCurrentUser(req: Request, res: Response): string | undefined {
  const id = currentUser(req);
  if (!id) res.status(401).json({ error: "Login required" });
  return id;
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function redirectReplitEmailResult(
  res: Response,
  returnTo: string,
  key: string,
  value: string,
): void {
  const destination = new URL(returnTo, "https://salaryman.invalid");
  destination.searchParams.set(key, value);
  res.redirect(`${destination.pathname}${destination.search}${destination.hash}`);
}

function safeReplitLinkError(error: unknown): string {
  const allowed = new Set([
    "account_unavailable",
    "email_unverified",
    "email_already_linked",
    "email_in_use",
    "identity_in_use",
    "limit_reached",
    "login_required",
    "same_identity",
    "session_expired",
    "state",
  ]);
  const message = error instanceof Error ? error.message : "";
  if (allowed.has(message)) return message;
  const dbError = error as { code?: string; constraint?: string } | null;
  if (dbError?.code === "23505" && dbError.constraint === "account_identities_provider_email_unique_idx") {
    return "email_in_use";
  }
  if (dbError?.code === "23505") return "identity_in_use";
  return "unavailable";
}

async function attachReplitIdentity(
  userId: string,
  subject: string,
  email: string,
): Promise<void> {
  await db.transaction(async (tx) => {
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${email}))`);
    await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtext(${"replit-subject:" + subject}))`);
    const [user] = await tx.select({ id: usersTable.id, email: usersTable.email })
      .from(usersTable)
      .where(eq(usersTable.id, userId))
      .for("update")
      .limit(1);
    if (!user) throw new Error("account_unavailable");
    if (!user.email) throw new Error("account_unavailable");
    if (normalizeEmail(user.email) === email) throw new Error("email_already_linked");

    const [primaryIdentityOwner] = await tx.select({ id: usersTable.id })
      .from(usersTable)
      .where(eq(usersTable.id, subject))
      .limit(1);
    if (primaryIdentityOwner) {
      throw new Error(primaryIdentityOwner.id === userId ? "same_identity" : "identity_in_use");
    }

    const [identity] = await tx.select().from(accountIdentitiesTable).where(and(
      eq(accountIdentitiesTable.provider, REPLIT_IDENTITY_PROVIDER),
      eq(accountIdentitiesTable.providerUserId, subject),
    )).limit(1);
    if (identity && identity.userId !== userId) throw new Error("identity_in_use");

    const [primaryOwner] = await tx.select({ id: usersTable.id }).from(usersTable)
      .where(userEmailLookupCondition(email))
      .limit(1);
    if (primaryOwner && primaryOwner.id !== userId) throw new Error("email_in_use");

    const [linkedEmail] = await tx.select({
      id: accountIdentitiesTable.id,
      userId: accountIdentitiesTable.userId,
      providerUserId: accountIdentitiesTable.providerUserId,
    }).from(accountIdentitiesTable)
      .where(linkedEmailLookupCondition(email))
      .limit(1);
    if (linkedEmail && linkedEmail.userId !== userId) throw new Error("email_in_use");
    if (linkedEmail && linkedEmail.providerUserId !== subject) throw new Error("email_already_linked");

    if (identity) {
      await tx.update(accountIdentitiesTable)
        .set({ providerEmail: email, providerEmailIndex: email, updatedAt: new Date() })
        .where(eq(accountIdentitiesTable.id, identity.id));
      return;
    }

    const linkedIdentities = await tx.select({ id: accountIdentitiesTable.id })
      .from(accountIdentitiesTable)
      .where(and(
        eq(accountIdentitiesTable.userId, userId),
        eq(accountIdentitiesTable.provider, REPLIT_IDENTITY_PROVIDER),
        isNotNull(accountIdentitiesTable.providerEmail),
      ));
    if (linkedIdentities.length >= MAX_REPLIT_SIGN_IN_EMAILS - 1) {
      throw new Error("limit_reached");
    }

    await tx.insert(accountIdentitiesTable).values({
      userId,
      provider: REPLIT_IDENTITY_PROVIDER,
      providerUserId: subject,
      providerEmail: email,
      providerEmailIndex: email,
    });
  });
}

router.get("/auth/replit/emails", async (req, res) => {
  const userId = requireCurrentUser(req, res);
  if (!userId) return;
  const [user] = await db.select({ email: usersTable.email }).from(usersTable)
    .where(eq(usersTable.id, userId)).limit(1);
  if (!user) {
    res.status(404).json({ error: "Account not found" });
    return;
  }
  const linked = await db.select({
    id: accountIdentitiesTable.id,
    email: accountIdentitiesTable.providerEmail,
    createdAt: accountIdentitiesTable.createdAt,
  }).from(accountIdentitiesTable).where(and(
    eq(accountIdentitiesTable.userId, userId),
    eq(accountIdentitiesTable.provider, REPLIT_IDENTITY_PROVIDER),
    isNotNull(accountIdentitiesTable.providerEmail),
  ));
  const linkedEmails = linked.flatMap((identity) => identity.email
    ? [{ id: identity.id, email: identity.email, createdAt: identity.createdAt }]
    : []);
  const remainingSlots = user.email
    ? Math.max(0, MAX_REPLIT_SIGN_IN_EMAILS - 1 - linkedEmails.length)
    : 0;
  res.json({
    primaryEmail: user.email,
    linkedEmails,
    maxEmails: MAX_REPLIT_SIGN_IN_EMAILS,
    remainingSlots,
  });
});

router.get("/auth/replit/connect", async (req, res) => {
  const returnTo = getSafeReturnTo(req.query.returnTo);
  const userId = currentUser(req);
  if (!userId) {
    redirectReplitEmailResult(res, returnTo, "replit_email_error", "login_required");
    return;
  }
  try {
    const [user] = await db.select({ email: usersTable.email }).from(usersTable)
      .where(eq(usersTable.id, userId)).limit(1);
    const linked = await db.select({ id: accountIdentitiesTable.id })
      .from(accountIdentitiesTable)
      .where(and(
        eq(accountIdentitiesTable.userId, userId),
        eq(accountIdentitiesTable.provider, REPLIT_IDENTITY_PROVIDER),
        isNotNull(accountIdentitiesTable.providerEmail),
      ));
    if (!user?.email) {
      redirectReplitEmailResult(res, returnTo, "replit_email_error", "account_unavailable");
      return;
    }
    if (linked.length >= MAX_REPLIT_SIGN_IN_EMAILS - 1) {
      redirectReplitEmailResult(res, returnTo, "replit_email_error", "limit_reached");
      return;
    }

    const config = await getOidcConfig();
    const callbackUrl = `${getOrigin(req)}/api/auth/replit/callback`;
    const state = oidc.randomState();
    const nonce = oidc.randomNonce();
    const codeVerifier = oidc.randomPKCECodeVerifier();
    const codeChallenge = await oidc.calculatePKCECodeChallenge(codeVerifier);
    setOidcCookie(res, "replit_link_user", userId);
    setOidcCookie(res, "replit_link_return_to", returnTo);
    setOidcCookie(res, "replit_link_state", state);
    setOidcCookie(res, "replit_link_nonce", nonce);
    setOidcCookie(res, "replit_link_code_verifier", codeVerifier);
    const authorizationUrl = oidc.buildAuthorizationUrl(config, {
      redirect_uri: callbackUrl,
      scope: "openid email profile offline_access",
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      prompt: "login consent",
      state,
      nonce,
    });
    res.redirect(authorizationUrl.href);
  } catch {
    redirectReplitEmailResult(res, returnTo, "replit_email_error", "unavailable");
  }
});

router.get("/auth/replit/callback", async (req, res) => {
  const returnTo = getSafeOidcReturnTo(req.cookies?.replit_link_return_to);
  const expectedState = req.cookies?.replit_link_state;
  const nonce = req.cookies?.replit_link_nonce;
  const codeVerifier = req.cookies?.replit_link_code_verifier;
  const userId = req.cookies?.replit_link_user as string | undefined;
  const cookieNames = [
    "replit_link_user",
    "replit_link_return_to",
    "replit_link_state",
    "replit_link_nonce",
    "replit_link_code_verifier",
  ];
  for (const name of cookieNames) res.clearCookie(name, { path: "/" });

  const { code, state, error } = req.query;
  if (error || typeof code !== "string" || !expectedState || state !== expectedState || !nonce || !codeVerifier) {
    redirectReplitEmailResult(res, returnTo, "replit_email_error", "state");
    return;
  }
  if (!userId || currentUser(req) !== userId) {
    redirectReplitEmailResult(res, returnTo, "replit_email_error", "session_expired");
    return;
  }

  try {
    const config = await getOidcConfig();
    const callbackUrl = `${getOrigin(req)}/api/auth/replit/callback`;
    const callbackUrlWithParams = new URL(`${callbackUrl}?${new URL(req.url, callbackUrl).searchParams}`);
    const tokens = await oidc.authorizationCodeGrant(config, callbackUrlWithParams, {
      pkceCodeVerifier: codeVerifier,
      expectedNonce: nonce,
      expectedState,
      idTokenExpected: true,
    });
    const claims = tokens.claims();
    const subject = typeof claims?.sub === "string" ? claims.sub : "";
    const email = typeof claims?.email === "string" ? normalizeEmail(claims.email) : "";
    if (!subject || !email || claims?.email_verified !== true) {
      redirectReplitEmailResult(res, returnTo, "replit_email_error", "email_unverified");
      return;
    }
    if (subject === userId) {
      redirectReplitEmailResult(res, returnTo, "replit_email_error", "same_identity");
      return;
    }
    await attachReplitIdentity(userId, subject, email);
    redirectReplitEmailResult(res, returnTo, "replit_email_linked", "1");
  } catch (linkError) {
    redirectReplitEmailResult(res, returnTo, "replit_email_error", safeReplitLinkError(linkError));
  }
});

router.delete("/auth/replit/emails/:identityId", async (req, res) => {
  const userId = requireCurrentUser(req, res);
  if (!userId) return;
  const [identity] = await db.select({
    id: accountIdentitiesTable.id,
    providerUserId: accountIdentitiesTable.providerUserId,
  })
    .from(accountIdentitiesTable)
    .where(and(
      eq(accountIdentitiesTable.id, req.params.identityId),
      eq(accountIdentitiesTable.userId, userId),
      eq(accountIdentitiesTable.provider, REPLIT_IDENTITY_PROVIDER),
      isNotNull(accountIdentitiesTable.providerEmail),
    ))
    .limit(1);
  if (!identity) {
    res.status(404).json({ error: "Linked sign-in not found" });
    return;
  }
  await db.delete(accountIdentitiesTable).where(and(
    eq(accountIdentitiesTable.id, identity.id),
    eq(accountIdentitiesTable.userId, userId),
    eq(accountIdentitiesTable.provider, REPLIT_IDENTITY_PROVIDER),
  ));
  const sessionEnded = req.linkedReplitSubject === identity.providerUserId;
  if (sessionEnded) await clearSession(res, getSessionId(req));
  res.json({ success: true, sessionEnded });
});

router.get("/auth/providers", (req, res) => {
  const host = new URL(getOrigin(req)).host;
  res.json({ replit: true, clerk: false, discord: discordConfigured(), github: !!resolveGithubCreds(host) });
});

function connectRoute(provider: "discord" | "github") {
  return async (req: Request, res: Response) => {
    const returnTo = getSafeReturnTo(req.query.returnTo);
    const userId = currentUser(req);
    if (!userId) {
      res.redirect(`${returnTo}?${provider}_link_error=login_required`);
      return;
    }
    const origin = getOrigin(req);
    const state = oauthState();
    if (provider === "discord" && !discordConfigured()) {
      res.redirect(`${returnTo}?discord_link_error=unavailable`);
      return;
    }
    const githubCreds = provider === "github" ? resolveGithubCreds(new URL(origin).host) : null;
    if (provider === "github" && !githubCreds) {
      res.redirect(`${returnTo}?github_link_error=unavailable`);
      return;
    }
    setOAuthCookie(res, `${provider}_state`, state);
    setOAuthCookie(res, `${provider}_return_to`, returnTo);
    setOAuthCookie(res, `${provider}_link_user`, userId);
    const redirectUri = `${origin}/api/auth/${provider}/callback`;
    res.redirect(provider === "discord"
      ? buildDiscordAuthUrl({ redirectUri, state })
      : buildGithubAuthUrl({ redirectUri, state, creds: githubCreds! }));
  };
}

router.get("/auth/discord/connect", connectRoute("discord"));
router.get("/auth/github/connect", connectRoute("github"));

function statusRoute(provider: "discord" | "github") {
  return async (req: Request, res: Response) => {
    const userId = requireCurrentUser(req, res);
    if (!userId) return;
    const [link] = await db.select().from(accountIdentitiesTable).where(and(
      eq(accountIdentitiesTable.userId, userId), eq(accountIdentitiesTable.provider, provider),
    ));
    res.json({
      configured: provider === "discord" ? discordConfigured() : githubConfigured(new URL(getOrigin(req)).host),
      linked: !!link,
      ...(provider === "discord" ? { discordUsername: link?.providerUsername ?? null } : { githubLogin: link?.providerUsername ?? null }),
      linkedAt: link?.createdAt ?? null,
    });
  };
}
router.get("/auth/discord/status", statusRoute("discord"));
router.get("/auth/github/status", statusRoute("github"));

function disconnectRoute(provider: "discord" | "github") {
  return async (req: Request, res: Response) => {
    const userId = requireCurrentUser(req, res);
    if (!userId) return;
    await db.delete(accountIdentitiesTable).where(and(
      eq(accountIdentitiesTable.userId, userId), eq(accountIdentitiesTable.provider, provider),
    ));
    res.json({ success: true });
  };
}
router.post("/auth/discord/disconnect", disconnectRoute("discord"));
router.post("/auth/github/disconnect", disconnectRoute("github"));

async function linkCallback(provider: "discord" | "github", req: Request, res: Response): Promise<void> {
  const returnTo = getSafeReturnTo(req.cookies?.[`${provider}_return_to`]);
  const expectedState = req.cookies?.[`${provider}_state`];
  const linkUserId = req.cookies?.[`${provider}_link_user`] as string | undefined;
  for (const name of ["state", "return_to", "link_user"]) res.clearCookie(`${provider}_${name}`, { path: "/" });
  const { code, state, error } = req.query;
  if (error || typeof code !== "string" || !expectedState || state !== expectedState) {
    res.redirect(`${returnTo}?${provider}_link_error=state`);
    return;
  }
  // Clerk validates the current cookie again on this callback. The short-lived
  // state cookie alone cannot authorize linking an external identity.
  if (!linkUserId || currentUser(req) !== linkUserId) {
    res.redirect(`${returnTo}?${provider}_link_error=session`);
    return;
  }
  try {
    const origin = getOrigin(req);
    const redirectUri = `${origin}/api/auth/${provider}/callback`;
    let providerUserId: string;
    let username: string | null;
    if (provider === "discord") {
      const accessToken = await exchangeDiscordCode({ code, redirectUri });
      const profile = await fetchDiscordProfile(accessToken);
      providerUserId = String(profile.id);
      username = profile.global_name || profile.username || null;
      if (guildJoinConfigured()) await addUserToGuild({ userId: profile.id, accessToken });
    } else {
      const creds = resolveGithubCreds(new URL(origin).host);
      if (!creds) throw new Error("GitHub OAuth is not configured for this host");
      const profile = await fetchGithubProfile(await exchangeGithubCode({ code, redirectUri, creds }));
      providerUserId = String(profile.id);
      username = profile.login ?? null;
    }
    const [existing] = await db.select().from(accountIdentitiesTable).where(and(
      eq(accountIdentitiesTable.provider, provider),
      eq(accountIdentitiesTable.providerUserId, providerUserId),
    ));
    if (existing && existing.userId !== linkUserId) {
      res.redirect(`${returnTo}?${provider}_link_error=already_linked`);
      return;
    }
    if (existing) {
      await db.update(accountIdentitiesTable).set({ providerUsername: username, updatedAt: new Date() })
        .where(eq(accountIdentitiesTable.id, existing.id));
    } else {
      await db.insert(accountIdentitiesTable).values({
        userId: linkUserId, provider, providerUserId, providerUsername: username,
      });
    }
    res.redirect(`${returnTo}?${provider}_linked=1`);
  } catch (error) {
    console.error(`[Auth] ${provider} connect failed:`, error);
    res.redirect(`${returnTo}?${provider}_link_error=failed`);
  }
}

router.get("/auth/discord/callback", (req, res) => linkCallback("discord", req, res));
router.get("/auth/github/callback", (req, res) => linkCallback("github", req, res));

export default router;