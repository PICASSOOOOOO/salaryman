BEGIN;

ALTER TABLE "time_entries"
  ALTER COLUMN "employee_name" TYPE text,
  ALTER COLUMN "project" TYPE text;

ALTER TABLE "estimates"
  ALTER COLUMN "client_name" TYPE text,
  ALTER COLUMN "client_email" TYPE text;

DROP INDEX "estimates_client_idx";

ALTER TABLE "vendors"
  ALTER COLUMN "name" TYPE text,
  ALTER COLUMN "contact_name" TYPE text,
  ALTER COLUMN "email" TYPE text,
  ALTER COLUMN "phone" TYPE text,
  ALTER COLUMN "website" TYPE text,
  ALTER COLUMN "tax_id" TYPE text;

COMMIT;
