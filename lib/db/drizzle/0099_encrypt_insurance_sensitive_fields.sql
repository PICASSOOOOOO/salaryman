BEGIN;

ALTER TABLE "insurance_agency_connections"
  ALTER COLUMN "agency_name" TYPE text,
  ALTER COLUMN "npn" TYPE text;

ALTER TABLE "insurance_clients"
  ALTER COLUMN "first_name" TYPE text,
  ALTER COLUMN "last_name" TYPE text,
  ALTER COLUMN "email" TYPE text,
  ALTER COLUMN "phone" TYPE text,
  ALTER COLUMN "date_of_birth" TYPE text,
  ALTER COLUMN "state" TYPE text,
  ALTER COLUMN "zip_code" TYPE text;

ALTER TABLE "insurance_policies"
  ALTER COLUMN "policy_number" TYPE text,
  ALTER COLUMN "plan_name" TYPE text,
  ALTER COLUMN "plan_type" TYPE text,
  ALTER COLUMN "effective_date" TYPE text,
  ALTER COLUMN "termination_date" TYPE text,
  ALTER COLUMN "external_id" TYPE text;

ALTER TABLE "insurance_call_logs"
  ALTER COLUMN "call_sid" TYPE text,
  ALTER COLUMN "caller_phone" TYPE text;

COMMIT;
