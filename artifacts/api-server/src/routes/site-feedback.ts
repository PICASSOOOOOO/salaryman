import { Router, type IRouter, type Request } from "express";
import { db, feedbackTable } from "@workspace/db";
import { desc } from "drizzle-orm";
import { isPlatformAdminEmail } from "../lib/plan";

// Public /feedback page. Anyone can submit (free feature rule); only the
// Picasso owner can read. Separate from /feedback (the signed-in triage inbox).
const router: IRouter = Router();

const USES = ["regularly", "once", "looking"] as const;
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 60 * 60 * 1000;
const hits = new Map<string, { count: number; resetAt: number }>();

// shortcut: in-memory per process, resets on restart; move to the DB or Redis if we run more than one instance.
export function allowSubmission(ip: string, now = Date.now()): boolean {
  const entry = hits.get(ip);
  if (!entry || now > entry.resetAt) {
    hits.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) return false;
  entry.count += 1;
  return true;
}

setInterval(() => {
  const now = Date.now();
  for (const [ip, entry] of hits) if (now > entry.resetAt) hits.delete(ip);
}, 10 * 60 * 1000).unref();

// The last X-Forwarded-For hop is the one our own proxy appended; earlier hops are client-controlled.
function clientIp(req: Request): string {
  const xff = (req.headers["x-forwarded-for"] as string | undefined)?.split(",").map((s) => s.trim()).filter(Boolean);
  return xff?.at(-1) || req.socket.remoteAddress || "unknown";
}

// Plain text only: drop tags and control characters, keep newlines and tabs.
function clean(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  return value
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .trim()
    .slice(0, max);
}

export type ParsedFeedback =
  | { ok: true; spam: true }
  | { ok: true; spam: false; row: typeof feedbackTable.$inferInsert }
  | { ok: false; error: string };

export function parseFeedback(body: Record<string, unknown>): ParsedFeedback {
  if (typeof body.website === "string" && body.website.trim()) return { ok: true, spam: true };

  const uses = USES.find((u) => u === body.uses);
  if (!uses) return { ok: false, error: "Tell us whether you use salaryman." };

  if (typeof body.message !== "string" || body.message.length > 2000) {
    return { ok: false, error: "Message is required (max 2000 characters)." };
  }
  const message = clean(body.message, 2000);
  if (!message) return { ok: false, error: "Message is required (max 2000 characters)." };

  let rating: number | null = null;
  if (body.rating !== undefined && body.rating !== null && body.rating !== "") {
    const n = Number(body.rating);
    if (!Number.isInteger(n) || n < 1 || n > 5) return { ok: false, error: "Rating must be 1 to 5." };
    rating = n;
  }

  const email = clean(body.email, 320) || null;
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { ok: false, error: "That email doesn't look right." };

  let pageUrl: string | null = null;
  try {
    const url = new URL(String(body.pageUrl ?? ""));
    if (url.protocol === "https:" || url.protocol === "http:") pageUrl = url.href.slice(0, 500);
  } catch {
    // missing or invalid URL: store nothing
  }

  return {
    ok: true,
    spam: false,
    row: {
      uses,
      rating,
      message,
      name: clean(body.name, 200) || null,
      email,
      version: clean(body.version, 50) || null,
      pageUrl,
    },
  };
}

router.post("/site-feedback", async (req, res) => {
  if (!allowSubmission(clientIp(req))) {
    res.status(429).json({ error: "Too many submissions. Try again in an hour." });
    return;
  }
  const parsed = parseFeedback((req.body ?? {}) as Record<string, unknown>);
  if (!parsed.ok) { res.status(400).json({ error: parsed.error }); return; }
  // Honeypot hit: answer like a success so bots don't learn anything.
  if (parsed.spam) { res.status(201).json({ ok: true }); return; }
  try {
    await db.insert(feedbackTable).values(parsed.row);
    res.status(201).json({ ok: true });
  } catch (e) {
    console.error("[site-feedback] insert failed:", e);
    res.status(500).json({ error: "Could not save your feedback. Please try again." });
  }
});

router.get("/site-feedback", async (req, res) => {
  if (!req.isAuthenticated?.()) { res.status(401).json({ error: "Sign in required" }); return; }
  if (!isPlatformAdminEmail(req.user?.email)) { res.status(403).json({ error: "Owner only" }); return; }
  try {
    const rows = await db.select().from(feedbackTable).orderBy(desc(feedbackTable.createdAt)).limit(500);
    res.json({ feedback: rows });
  } catch (e) {
    console.error("[site-feedback] list failed:", e);
    res.status(500).json({ error: "Could not load feedback" });
  }
});

export default router;
