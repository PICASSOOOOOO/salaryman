import { createHmac, randomBytes, randomInt, randomUUID, timingSafeEqual } from "node:crypto";
import { Router, type Request, type Response } from "express";
import { and, count, eq, gt, inArray, isNull, lt, sql } from "drizzle-orm";
import * as oidc from "openid-client";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
  WebAuthnCredential,
} from "@simplewebauthn/server";
import {
  authEmailChallengesTable,
  authGoogleStatesTable,
  authPasskeysTable,
  authWebauthnChallengesTable,
  db,
  usersTable,
} from "@workspace/db";
import { createAppDataBlindIndexCandidates } from "@workspace/db/app-data-crypto";
import { getUncachableResendClient } from "../lib/resend-client";
import { getPublicBaseUrl } from "../lib/public-base-url";
import { createSession, SESSION_COOKIE, SESSION_TTL } from "../lib/replit-auth";
import {
  normalizeUserEmail,
  userEmailIndexCandidates,
  userEmailLookupCondition,
} from "../lib/user-email-index";

const router = Router();
const EMAIL_CHALLENGE_TTL_MS = 30 * 60 * 1000;
const WEBAUTHN_CHALLENGE_TTL_MS = 5 * 60 * 1000;
const EMAIL_INDEX_CONTEXT = "auth_email_challenges.email.index";
const WEBAUTHN_CHALLENGE_INDEX_CONTEXT = "auth_webauthn_challenges.challenge.index";
const MAX_EMAIL_ATTEMPTS = 5;
const MAX_EMAIL_REQUESTS_PER_WINDOW = 4;
const EMAIL_REQUEST_WINDOW_MS = 15 * 60 * 1000;
const NATIVE_SESSION_MARKER = "salaryman-native-v1";
const GOOGLE_STATE_COOKIE = "salaryman_google_state";
const GOOGLE_STATE_TTL_MS = 10 * 60 * 1000;
let googleOidcConfig: oidc.Configuration | null = null;

function secret(): string {
  const value = process.env.SESSION_SECRET?.trim();
  if (!value) throw new Error("SESSION_SECRET is required for native authentication.");
  return value;
}

function tokenHash(id: string, token: string): string {
  return createHmac("sha256", secret()).update(`${id}:${token}`).digest("hex");
}

function safeReturnTo(value: unknown): string {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//")) return "/";
  try {
    const target = new URL(value, "https://salaryman.invalid");
    return target.origin === "https://salaryman.invalid" ? `${target.pathname}${target.search}${target.hash}` : "/";
  } catch {
    return "/";
  }
}

function emailIndexes(email: string): string[] {
  return createAppDataBlindIndexCandidates(normalizeUserEmail(email), EMAIL_INDEX_CONTEXT);
}

function googleStateHash(state: string): string {
  return createHmac("sha256", secret()).update(`google:${state}`).digest("hex");
}

async function getGoogleOidcConfig(): Promise<oidc.Configuration> {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) throw new Error("Google sign-in is not configured.");
  if (!googleOidcConfig) {
    googleOidcConfig = await oidc.discovery(
      new URL("https://accounts.google.com"),
      clientId,
      clientSecret,
    );
  }
  return googleOidcConfig;
}

function emailSessionCookie(res: Response, sid: string): void {
  res.cookie(SESSION_COOKIE, sid, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL,
  });
}

async function getOrCreateVerifiedUser(email: string) {
  const normalizedEmail = normalizeUserEmail(email);
  return db.transaction(async (tx) => {
    const [existing] = await tx.select().from(usersTable)
      .where(userEmailLookupCondition(normalizedEmail))
      .limit(1);
    if (existing) {
      if (!existing.emailVerifiedAt) {
        const [verified] = await tx.update(usersTable)
          .set({ emailVerifiedAt: new Date(), updatedAt: new Date() })
          .where(eq(usersTable.id, existing.id))
          .returning();
        return verified ?? existing;
      }
      return existing;
    }

    const [created] = await tx.insert(usersTable).values({
      email: normalizedEmail,
      emailIndex: userEmailIndexCandidates(normalizedEmail)[0],
      emailVerifiedAt: new Date(),
    }).onConflictDoNothing().returning();
    if (created) return created;

    const [raced] = await tx.select().from(usersTable)
      .where(userEmailLookupCondition(normalizedEmail))
      .limit(1);
    if (!raced) throw new Error("Unable to resolve verified account.");
    return raced;
  });
}

async function createNativeSession(user: Awaited<ReturnType<typeof getOrCreateVerifiedUser>>): Promise<string> {
  return createSession({
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      profileImageUrl: user.profileImageUrl,
      username: user.username,
    },
    access_token: NATIVE_SESSION_MARKER,
  });
}

async function sendEmailChallenge(email: string, purpose: "otp" | "link", returnTo: string): Promise<boolean> {
  const normalizedEmail = normalizeUserEmail(email);
  const indexes = emailIndexes(normalizedEmail);
  const since = new Date(Date.now() - EMAIL_REQUEST_WINDOW_MS);
  const [recent] = await db.select({ total: count() }).from(authEmailChallengesTable)
    .where(and(
      inArray(authEmailChallengesTable.emailIndex, indexes),
      gt(authEmailChallengesTable.createdAt, since),
    ));
  if ((recent?.total ?? 0) >= MAX_EMAIL_REQUESTS_PER_WINDOW) return false;

  const id = randomUUID();
  const token = purpose === "otp" ? String(randomInt(100000, 1000000)) : randomBytes(32).toString("base64url");
  await db.insert(authEmailChallengesTable).values({
    id,
    email: normalizedEmail,
    emailIndex: indexes[0],
    tokenHash: tokenHash(purpose === "link" ? "" : id, token),
    purpose,
    returnTo: safeReturnTo(returnTo),
    expiresAt: new Date(Date.now() + EMAIL_CHALLENGE_TTL_MS),
  });

  const baseUrl = getPublicBaseUrl();
  const verifyUrl = `${baseUrl}/api/auth/native/email/verify-link?token=${encodeURIComponent(token)}`;
  const body = purpose === "otp"
    ? `<p><strong>${token}</strong> is your SALARYMAN sign-in code.</p><p>It expires in 30 minutes.</p>`
    : `<p><a href="${verifyUrl}">Verify your email and sign in to SALARYMAN</a></p><p>This link expires in 30 minutes and can be used once.</p>`;
  const { client, fromEmail } = await getUncachableResendClient();
  const result = await client.emails.send({
    from: fromEmail,
    to: normalizedEmail,
    // Code first, like Apple's own emails: iPhone Mail shows it in the notification
    // and offers it above the keyboard. A unique subject also stops Gmail from
    // stacking every sign-in email into one thread.
    subject: purpose === "otp" ? `${token} is your SALARYMAN sign-in code` : "Your SALARYMAN sign-in",
    html: body,
    text: purpose === "otp"
      ? `${token} is your SALARYMAN sign-in code. It expires in 30 minutes.`
      : `Verify your email and sign in to SALARYMAN: ${verifyUrl}`,
  });
  if (result.error) {
    // Log the provider's reason (no secrets, no address) so failures are diagnosable.
    console.error("[NativeAuth] Resend rejected sign-in email:", result.error.name ?? "", result.error.message ?? "");
    throw new Error("Unable to send sign-in email.");
  }
  return true;
}

router.post("/auth/native/email/request", async (req, res) => {
  const email = typeof req.body?.email === "string" ? normalizeUserEmail(req.body.email) : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) {
    res.status(400).json({ error: "Enter a valid email address." });
    return;
  }
  try {
    const [existing] = await db.select({
      emailVerifiedAt: usersTable.emailVerifiedAt,
    }).from(usersTable).where(userEmailLookupCondition(email)).limit(1);
    // Always send a typed code. A link opens the phone's default browser, so the
    // session lands there instead of in the bookmark/home-screen app that started
    // the sign-in. Entering the code also proves email ownership.
    void existing;
    const sent = await sendEmailChallenge(email, "otp", req.body?.returnTo);
    if (!sent) {
      // Say so instead of pretending an email is on its way.
      res.status(429).json({ error: "Too many sign-in emails requested. Wait a few minutes, then try again." });
      return;
    }
    res.status(202).json({ accepted: true });
  } catch (error) {
    console.error("[NativeAuth] sign-in email request failed:", error instanceof Error ? error.message : "unknown error");
    res.status(503).json({ error: "Sign-in email could not be sent. Try again shortly." });
  }
});

router.post("/auth/native/email/verify", async (req, res) => {
  const email = typeof req.body?.email === "string" ? normalizeUserEmail(req.body.email) : "";
  const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
    res.status(400).json({ error: "The sign-in code is invalid or expired." });
    return;
  }
  try {
    const [challenge] = await db.select().from(authEmailChallengesTable)
      .where(and(
        inArray(authEmailChallengesTable.emailIndex, emailIndexes(email)),
        eq(authEmailChallengesTable.purpose, "otp"),
        isNull(authEmailChallengesTable.consumedAt),
        gt(authEmailChallengesTable.expiresAt, new Date()),
        lt(authEmailChallengesTable.attempts, MAX_EMAIL_ATTEMPTS),
      ))
      .orderBy(sql`${authEmailChallengesTable.createdAt} DESC`)
      .limit(1);
    if (!challenge) {
      res.status(400).json({ error: "The sign-in code is invalid or expired." });
      return;
    }

    const expected = Buffer.from(challenge.tokenHash, "hex");
    const actual = Buffer.from(tokenHash(challenge.id, code), "hex");
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
      await db.update(authEmailChallengesTable)
        .set({ attempts: sql`${authEmailChallengesTable.attempts} + 1` })
        .where(and(
          eq(authEmailChallengesTable.id, challenge.id),
          isNull(authEmailChallengesTable.consumedAt),
          lt(authEmailChallengesTable.attempts, MAX_EMAIL_ATTEMPTS),
        ));
      res.status(400).json({ error: "The sign-in code is invalid or expired." });
      return;
    }

    const [consumed] = await db.update(authEmailChallengesTable)
      .set({ consumedAt: new Date() })
      .where(and(
        eq(authEmailChallengesTable.id, challenge.id),
        isNull(authEmailChallengesTable.consumedAt),
        gt(authEmailChallengesTable.expiresAt, new Date()),
      ))
      .returning({ id: authEmailChallengesTable.id });
    if (!consumed) {
      res.status(400).json({ error: "The sign-in code is invalid or expired." });
      return;
    }

    const user = await getOrCreateVerifiedUser(email);
    const sid = await createNativeSession(user);
    emailSessionCookie(res, sid);
    res.json({ ok: true, returnTo: safeReturnTo(req.body?.returnTo) });
  } catch {
    res.status(503).json({ error: "Sign-in could not be completed. Try again shortly." });
  }
});

router.get("/auth/native/email/verify-link", (req, res) => {
  const token = typeof req.query.token === "string" ? req.query.token : "";
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) {
    res.status(400).send("This sign-in link is invalid or expired.");
    return;
  }
  const action = `${getPublicBaseUrl(req)}/api/auth/native/email/verify-link`;
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Content-Security-Policy", "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'");
  res.type("html").send(`<!doctype html><meta charset="utf-8"><meta name="referrer" content="no-referrer"><title>SALARYMAN sign-in</title><main style="font:16px system-ui;max-width:28rem;margin:15vh auto;padding:1.5rem;color:#111"><h1>Confirm sign-in</h1><p>Continue to verify your email and sign in to SALARYMAN.</p><form method="post" action="${action}"><input type="hidden" name="token" value="${token}"><button style="padding:.8rem 1.2rem;background:#111;color:#fff;border:0">Continue</button></form></main>`);
});

router.post("/auth/native/email/verify-link", async (req, res) => {
  const token = typeof req.body?.token === "string" ? req.body.token : "";
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) {
    res.status(400).send("This sign-in link is invalid or expired.");
    return;
  }
  try {
    const [challenge] = await db.select().from(authEmailChallengesTable)
      .where(and(
        eq(authEmailChallengesTable.tokenHash, tokenHash("", token)),
        eq(authEmailChallengesTable.purpose, "link"),
        isNull(authEmailChallengesTable.consumedAt),
        gt(authEmailChallengesTable.expiresAt, new Date()),
        lt(authEmailChallengesTable.attempts, MAX_EMAIL_ATTEMPTS),
      ))
      .limit(1);
    if (!challenge) {
      res.status(400).send("This sign-in link is invalid or expired.");
      return;
    }
    const consumed = await db.update(authEmailChallengesTable)
      .set({ consumedAt: new Date() })
      .where(and(
        eq(authEmailChallengesTable.id, challenge.id),
        isNull(authEmailChallengesTable.consumedAt),
        gt(authEmailChallengesTable.expiresAt, new Date()),
      ))
      .returning({ id: authEmailChallengesTable.id });
    if (!consumed.length) {
      res.status(400).send("This sign-in link is invalid or expired.");
      return;
    }
    const user = await getOrCreateVerifiedUser(challenge.email);
    const sid = await createNativeSession(user);
    emailSessionCookie(res, sid);
    res.setHeader("Referrer-Policy", "no-referrer");
    res.redirect(challenge.returnTo);
  } catch {
    res.status(503).send("Sign-in could not be completed. Try again shortly.");
  }
});

router.get("/auth/native/google/start", async (req, res) => {
  try {
    const config = await getGoogleOidcConfig();
    const state = oidc.randomState();
    const nonce = oidc.randomNonce();
    const codeVerifier = oidc.randomPKCECodeVerifier();
    const codeChallenge = await oidc.calculatePKCECodeChallenge(codeVerifier);
    const callbackUrl = `${getPublicBaseUrl(req)}/api/auth/native/google/callback`;
    await db.insert(authGoogleStatesTable).values({
      stateHash: googleStateHash(state),
      nonce,
      codeVerifier,
      returnTo: safeReturnTo(req.query.returnTo),
      expiresAt: new Date(Date.now() + GOOGLE_STATE_TTL_MS),
    });
    const redirectTo = oidc.buildAuthorizationUrl(config, {
      redirect_uri: callbackUrl,
      scope: "openid email profile",
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      state,
      nonce,
      prompt: "select_account",
    });
    res.cookie(GOOGLE_STATE_COOKIE, state, {
      httpOnly: true,
      secure: true,
      sameSite: "lax",
      path: "/",
      maxAge: GOOGLE_STATE_TTL_MS,
    });
    res.redirect(redirectTo.href);
  } catch {
    res.status(503).send("Google sign-in is unavailable.");
  }
});

router.get("/auth/native/google/callback", async (req, res) => {
  const state = typeof req.query.state === "string" ? req.query.state : "";
  const cookieState = req.cookies?.[GOOGLE_STATE_COOKIE];
  res.clearCookie(GOOGLE_STATE_COOKIE, { path: "/" });
  if (!state || state !== cookieState) {
    res.redirect("/sign-in?error=google");
    return;
  }
  try {
    const stateHash = googleStateHash(state);
    const [stored] = await db.select().from(authGoogleStatesTable).where(and(
      eq(authGoogleStatesTable.stateHash, stateHash),
      gt(authGoogleStatesTable.expiresAt, new Date()),
    )).limit(1);
    if (!stored) {
      res.redirect("/sign-in?error=google");
      return;
    }
    const [consumed] = await db.delete(authGoogleStatesTable).where(and(
      eq(authGoogleStatesTable.stateHash, stateHash),
      gt(authGoogleStatesTable.expiresAt, new Date()),
    )).returning({ stateHash: authGoogleStatesTable.stateHash });
    if (!consumed) {
      res.redirect("/sign-in?error=google");
      return;
    }
    const callbackUrl = `${getPublicBaseUrl(req)}/api/auth/native/google/callback`;
    const currentUrl = new URL(`${callbackUrl}?${new URL(req.url, callbackUrl).searchParams}`);
    const tokens = await oidc.authorizationCodeGrant(await getGoogleOidcConfig(), currentUrl, {
      pkceCodeVerifier: stored.codeVerifier,
      expectedNonce: stored.nonce,
      expectedState: state,
      idTokenExpected: true,
    });
    const claims = tokens.claims();
    const email = typeof claims?.email === "string" ? normalizeUserEmail(claims.email) : "";
    if (!email || claims?.email_verified !== true) {
      res.redirect("/sign-in?error=google");
      return;
    }
    const user = await getOrCreateVerifiedUser(email);
    emailSessionCookie(res, await createNativeSession(user));
    res.setHeader("Referrer-Policy", "no-referrer");
    res.redirect(stored.returnTo);
  } catch {
    res.redirect("/sign-in?error=google");
  }
});

function webauthnConfig(req: Request) {
  const origin = getPublicBaseUrl(req);
  const url = new URL(origin);
  const rpID = process.env.WEBAUTHN_RP_ID?.trim() || url.hostname;
  return { origin, rpID };
}

async function saveWebauthnChallenge(challenge: string, purpose: string, userId: string | null) {
  await db.insert(authWebauthnChallengesTable).values({
    challenge,
    challengeIndex: challenge,
    purpose,
    userId,
    expiresAt: new Date(Date.now() + WEBAUTHN_CHALLENGE_TTL_MS),
  });
}

async function consumeWebauthnChallenge(challenge: string, purpose: string, userId?: string) {
  const where = and(
    inArray(
      authWebauthnChallengesTable.challengeIndex,
      createAppDataBlindIndexCandidates(challenge, WEBAUTHN_CHALLENGE_INDEX_CONTEXT),
    ),
    eq(authWebauthnChallengesTable.purpose, purpose),
    userId ? eq(authWebauthnChallengesTable.userId, userId) : isNull(authWebauthnChallengesTable.userId),
    gt(authWebauthnChallengesTable.expiresAt, new Date()),
  );
  const [row] = await db.select().from(authWebauthnChallengesTable).where(where).limit(1);
  if (!row) return null;
  const [deleted] = await db.delete(authWebauthnChallengesTable)
    .where(and(eq(authWebauthnChallengesTable.id, row.id), gt(authWebauthnChallengesTable.expiresAt, new Date())))
    .returning({ id: authWebauthnChallengesTable.id });
  return deleted ? row : null;
}

router.post("/auth/native/passkey/register/options", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in before adding a passkey." });
    return;
  }
  if (!req.user.emailVerifiedAt) {
    res.status(403).json({ error: "Verify your email before adding a passkey." });
    return;
  }
  try {
    const { origin, rpID } = webauthnConfig(req);
    const existing = await db.select().from(authPasskeysTable)
      .where(eq(authPasskeysTable.userId, req.user.id));
    const options = await generateRegistrationOptions({
      rpName: "SALARYMAN",
      rpID,
      userID: new TextEncoder().encode(req.user.id),
      userName: req.user.email || req.user.id,
      userDisplayName: [req.user.firstName, req.user.lastName].filter(Boolean).join(" ") || "SALARYMAN user",
      attestationType: "none",
      authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
      excludeCredentials: existing.map((passkey) => ({
        id: passkey.credentialId,
        transports: passkey.transports as never,
      })),
    });
    await saveWebauthnChallenge(options.challenge, "register", req.user.id);
    res.json({ options, origin });
  } catch {
    res.status(503).json({ error: "Passkey setup is unavailable." });
  }
});

router.post("/auth/native/passkey/register/verify", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Sign in before adding a passkey." });
    return;
  }
  const response = req.body?.response as RegistrationResponseJSON | undefined;
  const challenge = typeof req.body?.challenge === "string" ? req.body.challenge : "";
  if (!response || !challenge) {
    res.status(400).json({ error: "Passkey registration could not be verified." });
    return;
  }
  try {
    const { origin, rpID } = webauthnConfig(req);
    const savedChallenge = await consumeWebauthnChallenge(challenge, "register", req.user.id);
    if (!savedChallenge) {
      res.status(400).json({ error: "Passkey registration expired. Try again." });
      return;
    }
    const verification = await verifyRegistrationResponse({
      response,
      expectedChallenge: savedChallenge.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      requireUserVerification: true,
    });
    if (!verification.verified || !verification.registrationInfo) {
      res.status(400).json({ error: "Passkey registration could not be verified." });
      return;
    }
    const credential = verification.registrationInfo.credential;
    await db.insert(authPasskeysTable).values({
      userId: req.user.id,
      credentialId: credential.id,
      publicKey: Buffer.from(credential.publicKey).toString("base64url"),
      counter: credential.counter,
      transports: credential.transports ?? [],
      deviceType: verification.registrationInfo.credentialDeviceType,
      backedUp: verification.registrationInfo.credentialBackedUp,
      name: typeof req.body?.name === "string" ? req.body.name.slice(0, 120) : null,
    });
    res.json({ ok: true });
  } catch {
    res.status(400).json({ error: "Passkey registration could not be completed." });
  }
});

router.post("/auth/native/passkey/login/options", async (_req, res) => {
  try {
    const { rpID } = webauthnConfig(_req);
    const options = await generateAuthenticationOptions({
      rpID,
      userVerification: "required",
    });
    await saveWebauthnChallenge(options.challenge, "authenticate", null);
    res.json(options);
  } catch {
    res.status(503).json({ error: "Passkey sign-in is unavailable." });
  }
});

router.post("/auth/native/passkey/login/verify", async (req, res) => {
  const response = req.body?.response as AuthenticationResponseJSON | undefined;
  const challenge = typeof req.body?.challenge === "string" ? req.body.challenge : "";
  if (!response || !challenge || typeof response.id !== "string") {
    res.status(400).json({ error: "Passkey sign-in could not be verified." });
    return;
  }
  try {
    const [passkey] = await db.select().from(authPasskeysTable)
      .where(eq(authPasskeysTable.credentialId, response.id))
      .limit(1);
    const savedChallenge = await consumeWebauthnChallenge(challenge, "authenticate");
    if (!passkey || !savedChallenge) {
      res.status(401).json({ error: "Passkey sign-in could not be verified." });
      return;
    }
    const { origin, rpID } = webauthnConfig(req);
    const credential: WebAuthnCredential = {
      id: passkey.credentialId,
      publicKey: new Uint8Array(Buffer.from(passkey.publicKey, "base64url")),
      counter: passkey.counter,
      transports: passkey.transports as never,
    };
    const verification = await verifyAuthenticationResponse({
      response,
      expectedChallenge: savedChallenge.challenge,
      expectedOrigin: origin,
      expectedRPID: rpID,
      credential,
      requireUserVerification: true,
    });
    if (!verification.verified) {
      res.status(401).json({ error: "Passkey sign-in could not be verified." });
      return;
    }
    const [updated] = await db.update(authPasskeysTable).set({
      counter: verification.authenticationInfo.newCounter,
      backedUp: verification.authenticationInfo.credentialBackedUp,
    }).where(and(
      eq(authPasskeysTable.id, passkey.id),
      eq(authPasskeysTable.counter, passkey.counter),
    )).returning({ id: authPasskeysTable.id });
    if (!updated) {
      res.status(401).json({ error: "Passkey sign-in could not be verified." });
      return;
    }
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, passkey.userId)).limit(1);
    if (!user || !user.emailVerifiedAt) {
      res.status(401).json({ error: "This account needs email verification before sign-in." });
      return;
    }
    emailSessionCookie(res, await createNativeSession(user));
    res.json({ ok: true, returnTo: safeReturnTo(req.body?.returnTo) });
  } catch {
    res.status(401).json({ error: "Passkey sign-in could not be verified." });
  }
});

router.get("/auth/native/passkey", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const passkeys = await db.select({
    id: authPasskeysTable.id,
    name: authPasskeysTable.name,
    deviceType: authPasskeysTable.deviceType,
    backedUp: authPasskeysTable.backedUp,
    createdAt: authPasskeysTable.createdAt,
  }).from(authPasskeysTable).where(eq(authPasskeysTable.userId, req.user.id));
  res.json({ passkeys });
});

router.delete("/auth/native/passkey/:id", async (req, res) => {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  await db.delete(authPasskeysTable).where(and(
    eq(authPasskeysTable.id, req.params.id),
    eq(authPasskeysTable.userId, req.user.id),
  ));
  res.json({ ok: true });
});

export default router;
