import { Router, type IRouter, type Request } from "express";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { createSession, SESSION_COOKIE, SESSION_TTL } from "./replit-auth";

/**
 * Local-dev-only sign-in. Replit OIDC cannot call back to localhost, so a local
 * machine has no way to sign in. This router is mounted only when every guard
 * holds; on PTU/PU (Replit env present, or LOCAL_DEV_LOGIN unset) it does not exist
 * and /api/login keeps using Replit Auth unchanged.
 */
export function isLocalDevLoginEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.LOCAL_DEV_LOGIN === "1"
    && env.NODE_ENV !== "production"
    && !env.REPL_ID
    && !env.REPLIT_DEV_DOMAIN
    && !env.REPLIT_DEPLOYMENT;
}

const LOOPBACK_ADDR = /^(127\.\d{1,3}\.\d{1,3}\.\d{1,3}|::1|::ffff:127\.\d{1,3}\.\d{1,3}\.\d{1,3})$/;
const LOOPBACK_HOST = /^(localhost|127(?:\.\d{1,3}){3}|\[::1\])(?::\d+)?$/i;

export function isLoopbackRequest(req: Pick<Request, "headers" | "socket">): boolean {
  const forwarded = String(req.headers["x-forwarded-host"] ?? "").split(",")[0].trim();
  const host = forwarded || String(req.headers.host ?? "");
  return LOOPBACK_ADDR.test(req.socket.remoteAddress ?? "") && LOOPBACK_HOST.test(host);
}

function safeReturnTo(value: unknown): string {
  return typeof value === "string" && value.startsWith("/") && !value.startsWith("//") ? value : "/";
}

export function localDevLoginRouter(): IRouter {
  const router = Router();
  router.get("/login", async (req, res, next) => {
    if (!isLoopbackRequest(req)) { next(); return; }
    const id = "local-dev-user";
    const email = (process.env.LOCAL_DEV_LOGIN_EMAIL || "dev@salaryman.test").trim().toLowerCase();
    await db.insert(usersTable).values({ id, email, firstName: "Local", lastName: "Dev" }).onConflictDoNothing();
    const [user] = await db.select().from(usersTable).where(eq(usersTable.id, id)).limit(1);
    if (!user) { res.status(500).send("Local dev user could not be created."); return; }
    // No expires_at/refresh_token: the auth middleware never tries a Replit refresh.
    const sid = await createSession({
      user: {
        id: user.id, email: user.email, firstName: user.firstName, lastName: user.lastName,
        profileImageUrl: user.profileImageUrl, username: user.username,
      },
      access_token: "local-dev",
    });
    res.cookie(SESSION_COOKIE, sid, { httpOnly: true, secure: false, sameSite: "lax", path: "/", maxAge: SESSION_TTL });
    res.redirect(safeReturnTo(req.query.returnTo));
  });
  return router;
}
