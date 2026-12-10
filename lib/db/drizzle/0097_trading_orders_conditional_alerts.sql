BEGIN;

CREATE TABLE IF NOT EXISTS "bot_orders" (
  "id" serial PRIMARY KEY NOT NULL,
  "bot_id" integer NOT NULL,
  "source" varchar(20) DEFAULT 'manual' NOT NULL,
  "symbol" text NOT NULL,
  "description" text DEFAULT '' NOT NULL,
  "ticket" jsonb NOT NULL,
  "is_paper" boolean DEFAULT true NOT NULL,
  "status" varchar(20) DEFAULT 'WORKING' NOT NULL,
  "broker_order_id" text,
  "sim_state" jsonb,
  "fills" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "error" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "closed_at" timestamp with time zone
);

CREATE TABLE IF NOT EXISTS "bot_conditional_orders" (
  "id" serial PRIMARY KEY NOT NULL,
  "bot_id" integer NOT NULL,
  "symbol" text NOT NULL,
  "condition" jsonb NOT NULL,
  "ticket" jsonb NOT NULL,
  "status" varchar(20) DEFAULT 'PENDING' NOT NULL,
  "expires_at" timestamp with time zone,
  "triggered_at" timestamp with time zone,
  "order_id" integer,
  "last_checked_at" timestamp with time zone,
  "last_result" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS "bot_trade_alerts" (
  "id" serial PRIMARY KEY NOT NULL,
  "bot_id" integer NOT NULL,
  "symbol" text NOT NULL,
  "condition" jsonb NOT NULL,
  "message" text DEFAULT '' NOT NULL,
  "repeat" varchar(10) DEFAULT 'once' NOT NULL,
  "cooldown_minutes" integer DEFAULT 30 NOT NULL,
  "status" varchar(20) DEFAULT 'ACTIVE' NOT NULL,
  "last_triggered_at" timestamp with time zone,
  "trigger_count" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

ALTER TABLE "bot_orders"
  ADD CONSTRAINT "bot_orders_bot_id_bots_id_fk"
  FOREIGN KEY ("bot_id") REFERENCES "public"."bots"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "bot_conditional_orders"
  ADD CONSTRAINT "bot_conditional_orders_bot_id_bots_id_fk"
  FOREIGN KEY ("bot_id") REFERENCES "public"."bots"("id") ON DELETE cascade ON UPDATE no action;
ALTER TABLE "bot_conditional_orders"
  ADD CONSTRAINT "bot_conditional_orders_order_id_bot_orders_id_fk"
  FOREIGN KEY ("order_id") REFERENCES "public"."bot_orders"("id") ON DELETE set null ON UPDATE no action;
ALTER TABLE "bot_trade_alerts"
  ADD CONSTRAINT "bot_trade_alerts_bot_id_bots_id_fk"
  FOREIGN KEY ("bot_id") REFERENCES "public"."bots"("id") ON DELETE cascade ON UPDATE no action;

CREATE INDEX IF NOT EXISTS "bot_orders_bot_status_idx" ON "bot_orders" USING btree ("bot_id","status");
CREATE INDEX IF NOT EXISTS "bot_conditional_orders_bot_status_idx" ON "bot_conditional_orders" USING btree ("bot_id","status");
CREATE INDEX IF NOT EXISTS "bot_trade_alerts_bot_status_idx" ON "bot_trade_alerts" USING btree ("bot_id","status");

COMMIT;
