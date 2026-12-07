ALTER TABLE "account_identities" ADD COLUMN "provider_email" varchar(320);

CREATE UNIQUE INDEX "account_identities_provider_email_unique_idx"
  ON "account_identities" (lower("provider_email"))
  WHERE "provider_email" IS NOT NULL;
