import { type NextFunction, type Request, type Response } from "express";
import * as oidc from "openid-client";
import { and, eq } from "drizzle-orm";
import { accountIdentitiesTable, db, orgMembersTable, usersTable, type User as DbUser } from "@workspace/db";
import {
  clearSession,
  getOidcConfig,
  getSession,
  getSessionId,
  isReplitAuthFallbackEnabled,
  updateSession,
  type SessionData,
} from "../lib/replit-auth";
import { SessionTokenDecryptionError } from "../lib/session-token-crypto";
import { reconcileReferralInvites } from "../routes/referrals";
import { userEmailLookupCondition } from "../lib/user-email-index";
import { orgMemberInviteEmailLookupCondition } from "../lib/org-invite-email-index";

declare global {
  namespace Express {
    interface User extends DbUser {}

    interface Request {
      isAuthenticated(): this is AuthedRequest;
      user?: User | undefined;
      dbUser?: User | undefined;
      linkedReplitSubject?: string | undefined;
    }

    export interface AuthedRequest {
      user: User;
    }
  }
}

async function reconcilePendingMembers(user: DbUser): Promise<void> {
  if (!user.email) return;
  const pending = await db.select().from(orgMembersTable).where(and(
    orgMemberInviteEmailLookupCondition(user.email),
    eq(orgMembersTable.status, "invited"),
  ));
  for (const member of pending) {
    if (!member.userId.startsWith("pending_")) continue;
    const [existing] = await db.select().from(orgMembersTable).where(and(
      eq(orgMembersTable.orgId, member.orgId),
      eq(orgMembersTable.userId, user.id),
    ));
    if (existing) continue;
    await db.delete(orgMembersTable).where(and(
      eq(orgMembersTable.orgId, member.orgId),
      eq(orgMembersTable.userId, member.userId),
    ));
    await db.insert(orgMembersTable).values({
      ...member,
      userId: user.id,
      status: "active",
      joinedAt: new Date(),
      inviteEmailIndex: member.inviteEmail,
    });
  }
}

async function resolveLocalUser(session: SessionData): Promise<DbUser | undefined> {
  const email = session.user.email?.trim().toLowerCase();
  const [byId] = await db.select().from(usersTable).where(eq(usersTable.id, session.user.id)).limit(1);
  if (byId) return byId;
  if (!email) return undefined;
  const [byEmail] = await db.select().from(usersTable)
    .where(userEmailLookupCondition(email))
    .limit(1);
  return byEmail;
}

const NATIVE_AUTH_SESSION_MARKER = "salaryman-native-v1";

async function refreshIfExpired(sid: string, session: SessionData): Promise<SessionData | null> {
  const now = Math.floor(Date.now() / 1000);
  if (!session.expires_at || now <= session.expires_at) return session;
  // The salaryman session has its own lifetime (SESSION_TTL). Replit's access
  // token is only used to prove identity at sign-in, so a failed renewal must
  // not sign the user out mid-task (it did, about an hour after every login).
  if (!session.refresh_token) return session;
  try {
    const config = await getOidcConfig();
    const tokens = await oidc.refreshTokenGrant(config, session.refresh_token);
    session.access_token = tokens.access_token;
    session.refresh_token = tokens.refresh_token ?? session.refresh_token;
    session.expires_at = tokens.expiresIn() ? now + tokens.expiresIn()! : session.expires_at;
    await updateSession(sid, session);
    return session;
  } catch (error) {
    console.warn("[Auth] Replit token renewal failed; keeping the salaryman session:", error instanceof Error ? error.message : "unknown error");
    // Don't retry Replit on every request; try again in an hour.
    session.expires_at = now + 3600;
    await updateSession(sid, session).catch(() => {});
    return session;
  }
}

export async function authMiddleware(req: Request, res: Response, next: NextFunction) {
  req.isAuthenticated = function (this: Request) {
    return this.dbUser != null;
  } as Request["isAuthenticated"];

  const sid = getSessionId(req);
  if (!sid) {
    next();
    return;
  }

  try {
    let session: SessionData | null;
    try {
      session = await getSession(sid);
    } catch (error) {
      if (!(error instanceof SessionTokenDecryptionError)) throw error;
      await clearSession(res, sid);
      next();
      return;
    }
    if (!session?.user?.id) {
      await clearSession(res, sid);
      next();
      return;
    }

    if (session.access_token === "clerk-session") {
      await clearSession(res, sid);
      next();
      return;
    }

    const nativeSession = session.access_token === NATIVE_AUTH_SESSION_MARKER;
    if (!nativeSession && !isReplitAuthFallbackEnabled()) {
      await clearSession(res, sid);
      next();
      return;
    }
    const refreshed = nativeSession ? session : await refreshIfExpired(sid, session);
    if (!refreshed) {
      await clearSession(res, sid);
      next();
      return;
    }

    if (refreshed.linkedReplitSubject) {
      const [linkedIdentity] = await db
        .select({ id: accountIdentitiesTable.id })
        .from(accountIdentitiesTable)
        .where(and(
          eq(accountIdentitiesTable.provider, "replit"),
          eq(accountIdentitiesTable.providerUserId, refreshed.linkedReplitSubject),
          eq(accountIdentitiesTable.userId, refreshed.user.id),
        ))
        .limit(1);
      if (!linkedIdentity) {
        await clearSession(res, sid);
        next();
        return;
      }
    }

    const user = await resolveLocalUser(refreshed);
    if (!user) {
      await clearSession(res, sid);
      next();
      return;
    }

    req.dbUser = user;
    req.user = user;
    req.linkedReplitSubject = refreshed.linkedReplitSubject;
    void reconcilePendingMembers(user).catch(() => {});
    void reconcileReferralInvites(user, { isNew: false }).catch(() => {});
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  if (!req.dbUser) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  next();
}