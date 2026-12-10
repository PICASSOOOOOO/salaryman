BEGIN;

ALTER TABLE "tickets"
  ALTER COLUMN "subject" TYPE text,
  ALTER COLUMN "submitted_by_email" TYPE text,
  ALTER COLUMN "submitted_by_name" TYPE text;

ALTER TABLE "notifications"
  ALTER COLUMN "title" TYPE text;

COMMIT;
