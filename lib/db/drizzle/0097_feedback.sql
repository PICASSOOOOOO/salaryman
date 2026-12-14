CREATE TABLE IF NOT EXISTS "feedback" (
  "id" serial PRIMARY KEY NOT NULL,
  "uses" varchar(16) NOT NULL,
  "rating" smallint,
  "message" text NOT NULL,
  "name" varchar(200),
  "email" varchar(320),
  "version" varchar(50),
  "page_url" varchar(500),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "feedback_created_at_idx" ON "feedback" ("created_at");
