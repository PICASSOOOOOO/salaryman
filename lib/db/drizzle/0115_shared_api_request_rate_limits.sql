CREATE TABLE IF NOT EXISTS "api_request_rate_limits" (
  "key_hash" varchar(64) PRIMARY KEY NOT NULL,
  "request_count" integer NOT NULL CHECK ("request_count" > 0),
  "window_expires_at" timestamptz NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "api_request_rate_limits_expires_at_idx"
  ON "api_request_rate_limits" ("window_expires_at");
