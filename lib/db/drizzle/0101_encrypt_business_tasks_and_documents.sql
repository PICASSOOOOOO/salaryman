BEGIN;

ALTER TABLE "business_tasks"
  ALTER COLUMN "title" TYPE text,
  ALTER COLUMN "assignee" TYPE text,
  ALTER COLUMN "project" TYPE text,
  ALTER COLUMN "tags" TYPE text;

DROP INDEX "business_tasks_assignee_idx";

ALTER TABLE "announcements"
  ALTER COLUMN "author_name" TYPE text,
  ALTER COLUMN "title" TYPE text;

ALTER TABLE "invoices"
  ALTER COLUMN "client_name" TYPE text,
  ALTER COLUMN "client_email" TYPE text,
  ALTER COLUMN "client_address" TYPE text,
  ALTER COLUMN "invoice_number" TYPE text;

ALTER TABLE "contracts"
  ALTER COLUMN "party_a" TYPE text,
  ALTER COLUMN "party_b" TYPE text,
  ALTER COLUMN "compensation" TYPE text,
  ALTER COLUMN "jurisdiction" TYPE text;

COMMIT;
