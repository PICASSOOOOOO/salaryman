ALTER TABLE "service_listings"
  ADD COLUMN IF NOT EXISTS "hire_mode" varchar(8) DEFAULT 'instant' NOT NULL,
  ADD COLUMN IF NOT EXISTS "kind" varchar(8) DEFAULT 'gig' NOT NULL,
  ADD COLUMN IF NOT EXISTS "team_until" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "pablo_corp" boolean DEFAULT false NOT NULL,
  ADD COLUMN IF NOT EXISTS "delivery_note" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "delivery_url" varchar(1000),
  ADD COLUMN IF NOT EXISTS "delivery_file" varchar(500),
  ADD COLUMN IF NOT EXISTS "delivery_file_name" varchar(200),
  ADD COLUMN IF NOT EXISTS "delivery_hours" integer DEFAULT 0 NOT NULL,
  ADD COLUMN IF NOT EXISTS "delivered_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "redo_note" text DEFAULT '' NOT NULL,
  ADD COLUMN IF NOT EXISTS "paid_fiat" integer DEFAULT 0 NOT NULL;

CREATE TABLE IF NOT EXISTS "classified_applications" (
  "id" serial PRIMARY KEY NOT NULL,
  "listing_id" integer NOT NULL REFERENCES "service_listings"("id") ON DELETE cascade,
  "user_id" varchar(64) NOT NULL,
  "name" varchar(64) NOT NULL,
  "note" text DEFAULT '' NOT NULL,
  "ask_fiat" integer NOT NULL,
  "license_agreed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "classified_apps_listing_user_idx" ON "classified_applications" ("listing_id", "user_id");
CREATE INDEX IF NOT EXISTS "classified_apps_user_idx" ON "classified_applications" ("user_id");
