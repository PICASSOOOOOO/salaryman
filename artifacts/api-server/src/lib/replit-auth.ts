import crypto from "crypto";
import type { AuthUser } from "@workspace/api-zod";
import { db, sessionsTable } from "@workspace/db";
import { and, eq, or, sql } from "drizzle-orm";
import { type Request, type Response } from "express";
import * as oidc from "openid-client";
import {
  decryptSessionProfileName,
  decryptSessionToken,
  encryptSessionProfileName,
  encryptSessionToken,
} from "./session-token-crypto";

export const ISSUER_URL = process.env.ISSUER_URL ?? "https://replit.com/oidc";
export const SESSION_COOKIE = "sid";
export const SESSION_TTL = 7 * 24 * 60 * 60 * 1000;

export function isReplitAuthFallbackEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return env.REPLIT_AUTH_FALLBACK_ENABLED === "true" && Boolean(env.REPL_ID?.trim());
}

export interface SessionData {
  user: AuthUser;
  access_token: string;
  refresh_token?: string;
  expires_at?: number;
  linkedReplitSubject?: string;
}

function encodeSessionData(sid: string, data: SessionData): Record<string, unknown> {
  return {
    ...data,
    user: {
      ...data.user,
      firstName: encryptSessionProfileName(data.user.firstName, sid, data.user.id, "first_name"),
      lastName: encryptSessionProfileName(data.user.lastName, sid, data.user.id, "last_name"),
    },
    access_token: encryptSessionToken(data.access_token, sid, "access_token"),
    ...(data.refresh_token
      ? { refresh_token: encryptSessionToken(data.refresh_token, sid, "refresh_token") }
      : {}),
  };
}

function hashSessionId(sid: string): string {
  return crypto.createHash("sha256").update(sid).digest("hex");
}

function decodeSessionData(sid: string, stored: Record<string, unknown>): {
  session: SessionData;
  needsEncryption: boolean;
} {
  const session = { ...stored } as unknown as SessionData;
  let needsEncryption = false;
  if (session.user && typeof session.user.id === "string") {
    const firstName = decryptSessionProfileName(session.user.firstName, sid, session.user.id, "first_name");
    const lastName = decryptSessionProfileName(session.user.lastName, sid, session.user.id, "last_name");
    session.user = {
      ...session.user,
      firstName: firstName.name ?? null,
      lastName: lastName.name ?? null,
    };
    needsEncryption ||= firstName.needsEncryption || lastName.needsEncryption;
  }
  if (typeof stored.access_token === "string") {
    const decoded = decryptSessionToken(stored.access_token, sid, "access_token");
    session.access_token = decoded.token;
    needsEncryption ||= decoded.needsEncryption;
  }
  if (typeof stored.refresh_token === "string") {
    const decoded = decryptSessionToken(stored.refresh_token, sid, "refresh_token");
    session.refresh_token = decoded.token;
    needsEncryption ||= decoded.needsEncryption;
  }
  return { session, needsEncryption };
}

let oidcConfig: oidc.Configuration | null = null;

export async function getOidcConfig(): Promise<oidc.Configuration> {
  if (!oidcConfig) {
    if (!process.env.REPL_ID) throw new Error("REPL_ID is required for Replit Auth");
    oidcConfig = await oidc.discovery(new URL(ISSUER_URL), process.env.REPL_ID);
  }
  return oidcConfig;
}

export async function createSession(data: SessionData): Promise<string> {
  const sid = crypto.randomBytes(32).toString("hex");
  await db.insert(sessionsTable).values({
    sid: hashSessionId(sid),
    sess: encodeSessionData(sid, data),
    expire: new Date(Date.now() + SESSION_TTL),
  });
  return sid;
}

export async function getSession(sid: string): Promise<SessionData | null> {
  const hashedSid = hashSessionId(sid);
  let [row] = await db.select().from(sessionsTable).where(eq(sessionsTable.sid, hashedSid));
  if (!row) {
    // Active legacy sessions used the raw cookie value as their primary key.
    // Convert them lazily so deployments do not sign users out at once.
    [row] = await db.select().from(sessionsTable).where(eq(sessionsTable.sid, sid));
  }
  if (!row || row.expire < new Date()) {
    if (row) await deleteSession(sid);
    return null;
  }
  const stored = row.sess as Record<string, unknown>;
  const decoded = decodeSessionData(sid, stored);
  if (decoded.needsEncryption || row.sid !== hashedSid) {
    // Compare-and-set prevents lazy migration from overwriting a token refresh
    // that updated this session after the row was read.
    await db.update(sessionsTable).set({
      ...(decoded.needsEncryption ? { sess: encodeSessionData(sid, decoded.session) } : {}),
      ...(row.sid !== hashedSid ? { sid: hashedSid } : {}),
    })
      .where(and(
        eq(sessionsTable.sid, row.sid),
        sql`${sessionsTable.sess} = ${JSON.stringify(stored)}::jsonb`,
      ));
  }
  return decoded.session;
}

export async function updateSession(sid: string, data: SessionData): Promise<void> {
  await db.update(sessionsTable).set({
    sess: encodeSessionData(sid, data),
    expire: new Date(Date.now() + SESSION_TTL),
  }).where(eq(sessionsTable.sid, hashSessionId(sid)));
}

export async function deleteSession(sid: string): Promise<void> {
  const hashedSid = hashSessionId(sid);
  await db.delete(sessionsTable).where(or(
    eq(sessionsTable.sid, hashedSid),
    eq(sessionsTable.sid, sid),
  ));
}

export async function clearSession(res: Response, sid?: string): Promise<void> {
  if (sid) await deleteSession(sid);
  res.clearCookie(SESSION_COOKIE, { path: "/" });
}

export function getSessionId(req: Request): string | undefined {
  const header = req.headers.authorization;
  if (header?.startsWith("Bearer ")) return header.slice(7);
  return req.cookies?.[SESSION_COOKIE];
}