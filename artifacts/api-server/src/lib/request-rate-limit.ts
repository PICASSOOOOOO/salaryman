import { db } from "@workspace/db";
import { sql } from "drizzle-orm";
import { createHash } from "node:crypto";

const CLEANUP_INTERVAL_MS = 5 * 60_000;
let lastCleanupAt = Date.now();

function hashRateLimitKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export async function consumeRequestRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now = Date.now(),
): Promise<boolean> {
  if (!key || !Number.isSafeInteger(limit) || limit < 1 || !Number.isSafeInteger(windowMs) || windowMs < 1) {
    throw new Error("Invalid rate-limit configuration.");
  }

  const nowDate = new Date(now);
  const expiresAt = new Date(now + windowMs);
  const keyHash = hashRateLimitKey(key);
  const result = await db.execute(sql`
    INSERT INTO api_request_rate_limits (key_hash, request_count, window_expires_at)
    VALUES (${keyHash}, 1, ${expiresAt})
    ON CONFLICT (key_hash) DO UPDATE SET
      request_count = CASE
        WHEN api_request_rate_limits.window_expires_at <= ${nowDate} THEN 1
        ELSE api_request_rate_limits.request_count + 1
      END,
      window_expires_at = CASE
        WHEN api_request_rate_limits.window_expires_at <= ${nowDate} THEN ${expiresAt}
        ELSE api_request_rate_limits.window_expires_at
      END
    RETURNING request_count AS "requestCount"
  `);
  const counter = result.rows[0] as { requestCount?: number } | undefined;

  if (!counter || typeof counter.requestCount !== "number") {
    throw new Error("Rate-limit counter update returned no row.");
  }

  if (now - lastCleanupAt >= CLEANUP_INTERVAL_MS) {
    lastCleanupAt = now;
    try {
      await db.execute(sql`
        DELETE FROM api_request_rate_limits
        WHERE window_expires_at < ${nowDate}
      `);
    } catch {
      // Cleanup is best-effort; the atomic counter update remains authoritative.
    }
  }

  return counter.requestCount <= limit;
}
