CREATE TABLE "vault_protected_records" (
  "id" uuid PRIMARY KEY NOT NULL,
  "owner_user_id" varchar(256) NOT NULL,
  "record_type" varchar(32) NOT NULL,
  "ciphertext" text NOT NULL,
  "shared_org_id" integer,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "vault_protected_records_shared_org_id_organizations_id_fk"
    FOREIGN KEY ("shared_org_id") REFERENCES "public"."organizations"("id") ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX "vault_protected_records_owner_updated_idx"
  ON "vault_protected_records" USING btree ("owner_user_id", "updated_at");
--> statement-breakpoint
CREATE INDEX "vault_protected_records_shared_updated_idx"
  ON "vault_protected_records" USING btree ("shared_org_id", "updated_at");
--> statement-breakpoint
CREATE TABLE "vault_access_events" (
  "id" serial PRIMARY KEY NOT NULL,
  "owner_user_id" varchar(256) NOT NULL,
  "actor_user_id" varchar(256) NOT NULL,
  "record_id" varchar(128),
  "record_type" varchar(32) NOT NULL,
  "action" varchar(40) NOT NULL,
  "org_id" integer,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "vault_access_events_org_id_organizations_id_fk"
    FOREIGN KEY ("org_id") REFERENCES "public"."organizations"("id") ON DELETE SET NULL
);
--> statement-breakpoint
CREATE INDEX "vault_access_events_owner_created_idx"
  ON "vault_access_events" USING btree ("owner_user_id", "created_at");
--> statement-breakpoint
CREATE INDEX "vault_access_events_record_created_idx"
  ON "vault_access_events" USING btree ("record_id", "created_at");
