ALTER TABLE "phone_numbers"
  ALTER COLUMN "friendly_name" TYPE text;
--> statement-breakpoint
ALTER TABLE "secretary_config"
  ALTER COLUMN "inbound_did" TYPE text,
  ALTER COLUMN "outbound_did" TYPE text;
--> statement-breakpoint
ALTER TABLE "pablo_outbound_campaigns"
  ALTER COLUMN "name" TYPE text;
--> statement-breakpoint
ALTER TABLE "call_center_agents"
  ALTER COLUMN "name" TYPE text,
  ALTER COLUMN "phone" TYPE text,
  ALTER COLUMN "email" TYPE text;
--> statement-breakpoint
ALTER TABLE "inbound_screenings"
  ALTER COLUMN "caller_number" TYPE text,
  ALTER COLUMN "caller_name" TYPE text,
  ALTER COLUMN "transferred_to_phone" TYPE text;
